import { describe, expect, it } from "vitest";

import type { ModelGateway } from "@/lib/model-gateway/types";
import { createChatInferenceStream } from "@/lib/chat-inference";
import {
  createInferenceTelemetry,
} from "@/lib/inference-telemetry";
import { readSseEvents } from "@/lib/sse";

function createTelemetryRecorder() {
  const events: Array<{ eventType: string; payload: Record<string, unknown> }> =
    [];

  const inferenceTelemetry = createInferenceTelemetry({
    deliver: async (payload) => {
      events.push({
        eventType: payload.eventType,
        payload: payload as Record<string, unknown>,
      });
    },
  });

  return { inferenceTelemetry, events };
}

describe("createChatInferenceStream", () => {
  it("emits started, first_token, and completed lifecycle events during successful streaming", async () => {
    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          yield "Hello";
          yield "!";
        })(),
      }),
    };

    const { inferenceTelemetry, events } = createTelemetryRecorder();

    const response = new Response(
      createChatInferenceStream(
        {
          conversationId: "conversation-1",
          visitorId: "visitor-1",
          content: "Hi there",
        },
        {
          contextBudget: { maxCharacters: 1000 },
          modelGateway: gateway,
          inferenceTelemetry,
          createInferenceId: () => "inference-1",
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: "Hi there" },
          ],
          createAssistantMessage: async () => ({
            id: "message-assistant-1",
            role: "assistant",
            content: "Hello!",
            createdAt: new Date("2026-01-01T00:00:01.000Z"),
          }),
          failInference: async () => {},
        },
      ),
    );

    await readSseEvents(response);

    expect(events.map((event) => event.eventType)).toEqual([
      "inference.started",
      "inference.first_token",
      "inference.completed",
    ]);
    expect(events[0]?.payload).toMatchObject({
      inferenceId: "inference-1",
      conversationId: "conversation-1",
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
    });
    expect(events[1]?.payload).toMatchObject({
      inferenceId: "inference-1",
      timeToFirstTokenMs: expect.any(Number),
    });
    expect(events[2]?.payload).toMatchObject({
      inferenceId: "inference-1",
      assistantMessageId: "message-assistant-1",
      latencyMs: expect.any(Number),
    });
  });

  it("includes provider setup in inference timing and does not block streaming on telemetry delivery", async () => {
    const providerSetupMs = 50;
    let releaseFirstTokenTelemetry!: () => void;
    const firstTokenTelemetryGate = new Promise<void>((resolve) => {
      releaseFirstTokenTelemetry = resolve;
    });
    let firstTokenTelemetryActive = false;
    let startedOccurredAt: string | undefined;
    let firstTokenLatencyMs: number | undefined;
    const inferenceBegin = Date.now();

    const inferenceTelemetry = createInferenceTelemetry({
      deliver: async (payload) => {
        if (payload.eventType === "inference.started") {
          startedOccurredAt = payload.occurredAt;
        }

        if (payload.eventType === "inference.first_token") {
          firstTokenLatencyMs = payload.timeToFirstTokenMs;
          firstTokenTelemetryActive = true;
          await firstTokenTelemetryGate;
          firstTokenTelemetryActive = false;
        }
      },
    });

    const gateway: ModelGateway = {
      streamChatInference: async () => {
        await new Promise((resolve) => setTimeout(resolve, providerSetupMs));

        return {
          metadata: {
            modelGateway: "nvidia-nim",
            modelPublisher: "meta",
            modelId: "meta/llama-3.1-8b-instruct",
          },
          stream: (async function* () {
            yield "Hello";
          })(),
        };
      },
    };

    const response = new Response(
      createChatInferenceStream(
        {
          conversationId: "conversation-1",
          visitorId: "visitor-1",
          content: "Hi there",
        },
        {
          contextBudget: { maxCharacters: 1000 },
          modelGateway: gateway,
          inferenceTelemetry,
          createInferenceId: () => "inference-1",
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: "Hi there" },
          ],
          createAssistantMessage: async () => ({
            id: "message-assistant-1",
            role: "assistant",
            content: "Hello",
            createdAt: new Date("2026-01-01T00:00:01.000Z"),
          }),
          failInference: async () => {},
        },
      ),
    );

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let receivedTextDelta = false;

    while (!receivedTextDelta) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }

      if (decoder.decode(value).includes("text_delta")) {
        receivedTextDelta = true;
      }
    }

    expect(receivedTextDelta).toBe(true);
    expect(firstTokenTelemetryActive).toBe(true);

    releaseFirstTokenTelemetry();

    while (true) {
      const { done } = await reader.read();
      if (done) {
        break;
      }
    }

    expect(Date.parse(startedOccurredAt!)).toBeLessThanOrEqual(
      inferenceBegin + 10,
    );
    expect(firstTokenLatencyMs!).toBeGreaterThanOrEqual(providerSetupMs - 5);
  });

  it("returns provider errors without calling failInference when started telemetry was never emitted", async () => {
    const gateway: ModelGateway = {
      streamChatInference: async () => {
        throw new Error("NVIDIA NIM unavailable");
      },
    };

    let failInferenceCalled = false;
    const { inferenceTelemetry } = createTelemetryRecorder();

    const response = new Response(
      createChatInferenceStream(
        {
          conversationId: "conversation-1",
          visitorId: "visitor-1",
          content: "Hi there",
        },
        {
          contextBudget: { maxCharacters: 1000 },
          modelGateway: gateway,
          inferenceTelemetry,
          createInferenceId: () => "inference-1",
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: "Hi there" },
          ],
          createAssistantMessage: async () => null,
          failInference: async () => {
            failInferenceCalled = true;
          },
        },
      ),
    );

    const events = await readSseEvents(response);

    expect(events.at(-1)).toEqual({
      event: "error",
      data: { error: "NVIDIA NIM unavailable" },
    });
    expect(failInferenceCalled).toBe(false);
  });

  it("does not surface unhandled rejections when telemetry delivery fails", async () => {
    const unhandledRejections: unknown[] = [];
    const onUnhandledRejection = (reason: unknown) => {
      unhandledRejections.push(reason);
    };

    process.on("unhandledRejection", onUnhandledRejection);

    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          yield "Hello";
        })(),
      }),
    };

    const inferenceTelemetry = createInferenceTelemetry({
      deliver: async () => {
        throw new Error("Ingestion API request failed with 503");
      },
    });

    const response = new Response(
      createChatInferenceStream(
        {
          conversationId: "conversation-1",
          visitorId: "visitor-1",
          content: "Hi there",
        },
        {
          contextBudget: { maxCharacters: 1000 },
          modelGateway: gateway,
          inferenceTelemetry,
          createInferenceId: () => "inference-1",
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: "Hi there" },
          ],
          createAssistantMessage: async () => ({
            id: "message-assistant-1",
            role: "assistant",
            content: "Hello",
            createdAt: new Date("2026-01-01T00:00:01.000Z"),
          }),
          failInference: async () => {},
        },
      ),
    );

    const events = await readSseEvents(response);

    await new Promise((resolve) => setTimeout(resolve, 0));

    process.off("unhandledRejection", onUnhandledRejection);

    expect(events.at(-1)?.event).toBe("assistant_message");
    expect(unhandledRejections).toEqual([]);
  });

  it("marks the Inference failed when streaming breaks", async () => {
    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          yield "partial";
          throw new Error("stream dropped");
        })(),
      }),
    };

    let failedInferenceId: string | undefined;
    const { inferenceTelemetry } = createTelemetryRecorder();

    const response = new Response(
      createChatInferenceStream(
        {
          conversationId: "conversation-1",
          visitorId: "visitor-1",
          content: "Hi there",
        },
        {
          contextBudget: { maxCharacters: 1000 },
          modelGateway: gateway,
          inferenceTelemetry,
          createInferenceId: () => "inference-1",
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: "Hi there" },
          ],
          createAssistantMessage: async () => null,
          failInference: async (input) => {
            failedInferenceId = input.inferenceId;
          },
        },
      ),
    );

    const events = await readSseEvents(response);

    expect(events.at(-1)).toEqual({
      event: "error",
      data: { error: "stream dropped" },
    });
    expect(failedInferenceId).toBe("inference-1");
  });
});

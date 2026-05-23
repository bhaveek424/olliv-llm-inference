import { describe, expect, it } from "vitest";

import type { ModelGateway } from "@/lib/model-gateway/types";
import { createChatInferenceStream } from "@/lib/chat-inference";
import {
  createInferenceTelemetry,
} from "@/lib/inference-telemetry";
import { readSseEvents } from "@/lib/sse";
import { TELEMETRY_PREVIEW_MAX_LENGTH } from "@/lib/telemetry-redaction";

const defaultPlannedModelMetadata = {
  modelGateway: "nvidia-nim",
  modelPublisher: "meta",
  modelId: "meta/llama-3.1-8b-instruct",
} as const;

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
          plannedModelMetadata: defaultPlannedModelMetadata,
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

  it("emits bounded redacted telemetry previews instead of full Message content", async () => {
    const sensitiveUserContent = `Reset my account for ${"secret-".repeat(80)} alice@example.com`;
    const sensitiveAssistantContent = `Use token sk-live123456789012345678901234567890 and ${"done-".repeat(80)}`;

    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          yield sensitiveAssistantContent;
        })(),
      }),
    };

    const { inferenceTelemetry, events } = createTelemetryRecorder();

    const response = new Response(
      createChatInferenceStream(
        {
          conversationId: "conversation-1",
          visitorId: "visitor-1",
          content: sensitiveUserContent,
        },
        {
          contextBudget: { maxCharacters: 10000 },
          modelGateway: gateway,
          inferenceTelemetry,
          createInferenceId: () => "inference-1",
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: sensitiveUserContent,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: sensitiveUserContent },
          ],
          createAssistantMessage: async () => ({
            id: "message-assistant-1",
            role: "assistant",
            content: sensitiveAssistantContent,
            createdAt: new Date("2026-01-01T00:00:01.000Z"),
          }),
          plannedModelMetadata: defaultPlannedModelMetadata,
        },
      ),
    );

    await readSseEvents(response);

    const startedPayload = events[0]?.payload;
    const completedPayload = events[2]?.payload;

    expect(startedPayload?.inputPreview).toEqual(expect.any(String));
    expect(startedPayload?.inputPreview).not.toBe(sensitiveUserContent);
    expect(startedPayload?.inputPreview).not.toContain("alice@example.com");
    expect(String(startedPayload?.inputPreview).length).toBeLessThanOrEqual(
      TELEMETRY_PREVIEW_MAX_LENGTH,
    );
    expect(startedPayload?.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });

    expect(completedPayload?.outputPreview).toEqual(expect.any(String));
    expect(completedPayload?.outputPreview).not.toBe(sensitiveAssistantContent);
    expect(completedPayload?.outputPreview).not.toContain("sk-live");
    expect(String(completedPayload?.outputPreview).length).toBeLessThanOrEqual(
      TELEMETRY_PREVIEW_MAX_LENGTH,
    );
    expect(completedPayload?.outputRedaction).toEqual({
      applied: true,
      matchedCategories: ["api_key"],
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
          plannedModelMetadata: defaultPlannedModelMetadata,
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

    expect(startedOccurredAt).toBeDefined();
    expect(firstTokenLatencyMs!).toBeGreaterThanOrEqual(providerSetupMs - 5);
  });

  it("emits inference.failed for provider setup failures", async () => {
    const gateway: ModelGateway = {
      streamChatInference: async () => {
        throw new Error("NVIDIA NIM unavailable");
      },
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
          createAssistantMessage: async () => null,
          plannedModelMetadata: defaultPlannedModelMetadata,
        },
      ),
    );

    const sseEvents = await readSseEvents(response);

    expect(sseEvents.at(-1)).toEqual({
      event: "error",
      data: { error: "NVIDIA NIM unavailable" },
    });
    expect(events).toEqual([
      {
        eventType: "inference.failed",
        payload: expect.objectContaining({
          inferenceId: "inference-1",
          conversationId: "conversation-1",
          errorType: "Error",
          errorPreview: "NVIDIA NIM unavailable",
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        }),
      },
    ]);
  });

  it("returns the provider error over SSE even while started telemetry is still delivering", async () => {
    let releaseStartedTelemetry!: () => void;
    const startedTelemetryGate = new Promise<void>((resolve) => {
      releaseStartedTelemetry = resolve;
    });

    const inferenceTelemetry = createInferenceTelemetry({
      deliver: async (payload) => {
        if (payload.eventType === "inference.started") {
          await startedTelemetryGate;
        }
      },
    });

    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          throw new Error("stream dropped");
        })(),
      }),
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
          createAssistantMessage: async () => null,
          plannedModelMetadata: defaultPlannedModelMetadata,
        },
      ),
    );

    const sseEvents = await readSseEvents(response);

    expect(sseEvents.at(-1)).toEqual({
      event: "error",
      data: { error: "stream dropped" },
    });

    releaseStartedTelemetry();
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
          plannedModelMetadata: defaultPlannedModelMetadata,
        },
      ),
    );

    const events = await readSseEvents(response);

    await new Promise((resolve) => setTimeout(resolve, 0));

    process.off("unhandledRejection", onUnhandledRejection);

    expect(events.at(-1)?.event).toBe("assistant_message");
    expect(unhandledRejections).toEqual([]);
  });

  it("emits inference.failed with redacted error metadata when streaming breaks", async () => {
    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          yield "partial";
          throw new Error("Contact alice@example.com failed");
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
          createAssistantMessage: async () => null,
          plannedModelMetadata: defaultPlannedModelMetadata,
        },
      ),
    );

    await readSseEvents(response);

    const failedEvent = events.find(
      (event) => event.eventType === "inference.failed",
    );

    expect(failedEvent?.payload).toMatchObject({
      inferenceId: "inference-1",
      errorType: "Error",
      errorPreview: expect.any(String),
      occurredAt: expect.any(String),
    });
    expect(failedEvent?.payload.errorPreview).not.toContain("alice@example.com");
    expect(failedEvent?.payload.errorRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("emits inference.failed when streaming breaks", async () => {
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
          createAssistantMessage: async () => null,
          plannedModelMetadata: defaultPlannedModelMetadata,
        },
      ),
    );

    const sseEvents = await readSseEvents(response);

    expect(sseEvents.at(-1)).toEqual({
      event: "error",
      data: { error: "stream dropped" },
    });
    expect(events.map((event) => event.eventType)).toEqual([
      "inference.started",
      "inference.first_token",
      "inference.failed",
    ]);
  });
});

import { describe, expect, it } from "vitest";

import type { ModelGateway } from "@/lib/model-gateway/types";
import { createChatInferenceStream } from "@/lib/chat-inference";
import { readSseEvents } from "@/lib/sse";

describe("createChatInferenceStream", () => {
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
          createUserMessage: async () => ({
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
          getConversationMessages: async () => [
            { role: "user", content: "Hi there" },
          ],
          startInference: async () => ({ id: "inference-1" }),
          createAssistantMessage: async () => null,
          completeInference: async () => {},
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

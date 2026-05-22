import { describe, expect, it } from "vitest";

import type { ModelGateway } from "@/lib/model-gateway/types";
import { readSseEvents } from "@/lib/sse";

import { createPostChatResponse, parseRequestJsonBody } from "./route";

describe("POST /api/conversations/[id]/messages", () => {
  it("persists the user Message, streams assistant text, and persists the assistant Message", async () => {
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

    let completedInference:
      | {
          inferenceId: string;
          assistantMessageId: string;
        }
      | undefined;

    const response = await createPostChatResponse(
      { conversationId: "conversation-1" },
      { content: "Hi there" },
      {
        readVisitorId: async () => "visitor-1",
        contextBudget: { maxCharacters: 1000 },
        modelGateway: gateway,
        createUserMessage: async (conversationId, visitorId, content) => {
          expect(conversationId).toBe("conversation-1");
          expect(visitorId).toBe("visitor-1");
          expect(content).toBe("Hi there");

          return {
            id: "message-user-1",
            role: "user",
            content: "Hi there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          };
        },
        getConversationMessages: async () => [
          { role: "user", content: "Hi there" },
        ],
        startInference: async (input) => {
          expect(input).toEqual({
            conversationId: "conversation-1",
            modelGateway: "nvidia-nim",
            modelPublisher: "meta",
            modelId: "meta/llama-3.1-8b-instruct",
          });

          return { id: "inference-1" };
        },
        createAssistantMessage: async (_conversationId, _visitorId, content) => {
          expect(content).toBe("Hello!");

          return {
            id: "message-assistant-1",
            role: "assistant",
            content: "Hello!",
            createdAt: new Date("2026-01-01T00:00:01.000Z"),
          };
        },
        completeInference: async (input) => {
          completedInference = input;
        },
        failInference: async () => {},
      },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");

    const events = await readSseEvents(response);

    expect(events).toContainEqual({
      event: "user_message",
      data: {
        message: {
          id: "message-user-1",
          role: "user",
          content: "Hi there",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      },
    });
    expect(
      events
        .filter((event) => event.event === "text_delta")
        .map((event) => (event.data as { delta: string }).delta)
        .join(""),
    ).toBe("Hello!");
    expect(events).toContainEqual({
      event: "assistant_message",
      data: {
        message: {
          id: "message-assistant-1",
          role: "assistant",
          content: "Hello!",
          createdAt: "2026-01-01T00:00:01.000Z",
        },
        inference: {
          id: "inference-1",
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
      },
    });
    expect(completedInference).toEqual({
      inferenceId: "inference-1",
      assistantMessageId: "message-assistant-1",
      completedAt: new Date("2026-01-01T00:00:01.000Z"),
    });
  });

  it("returns 400 for malformed JSON bodies", async () => {
    const request = new Request(
      "http://localhost/api/conversations/conversation-1/messages",
      {
        method: "POST",
        body: "{",
        headers: { "Content-Type": "application/json" },
      },
    );

    const result = await parseRequestJsonBody(request);

    expect(result.error?.status).toBe(400);
    expect(await result.error?.json()).toEqual({ error: "Invalid JSON body" });
  });
});

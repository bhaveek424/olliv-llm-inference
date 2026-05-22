import { describe, expect, it } from "vitest";

import { createPostMessageResponse } from "./route";

describe("POST /api/conversations/[id]/messages", () => {
  it("persists a user Message on the Conversation", async () => {
    const response = await createPostMessageResponse(
      { conversationId: "conversation-1" },
      { content: "Hello there" },
      {
        readVisitorId: async () => "visitor-1",
        createUserMessage: async (conversationId, visitorId, content) => {
          expect(conversationId).toBe("conversation-1");
          expect(visitorId).toBe("visitor-1");
          expect(content).toBe("Hello there");

          return {
            id: "message-1",
            role: "user" as const,
            content: "Hello there",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          };
        },
      },
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      message: {
        id: "message-1",
        role: "user",
        content: "Hello there",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
  });
});

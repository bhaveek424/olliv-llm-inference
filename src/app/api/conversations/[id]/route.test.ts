import { describe, expect, it } from "vitest";

import { createGetConversationResponse } from "./route";

describe("GET /api/conversations/[id]", () => {
  it("returns a Conversation with its persisted Messages", async () => {
    const response = await createGetConversationResponse(
      { conversationId: "conversation-1" },
      {
        readVisitorId: async () => "visitor-1",
        getConversationWithMessages: async (conversationId, visitorId) => {
          expect(conversationId).toBe("conversation-1");
          expect(visitorId).toBe("visitor-1");

          return {
            id: "conversation-1",
            title: "Hello there",
            messages: [
              {
                id: "message-1",
                role: "user" as const,
                content: "Hello there",
                createdAt: new Date("2026-01-01T00:00:00.000Z"),
              },
            ],
          };
        },
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "conversation-1",
      title: "Hello there",
      messages: [
        {
          id: "message-1",
          role: "user",
          content: "Hello there",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });
});

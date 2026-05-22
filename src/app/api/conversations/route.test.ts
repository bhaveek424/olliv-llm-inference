import { describe, expect, it } from "vitest";

import {
  createGetConversationsResponse,
  createPostConversationResponse,
} from "./route";

describe("GET /api/conversations", () => {
  it("lists Conversations for the current visitor", async () => {
    const response = await createGetConversationsResponse({
      readVisitorId: async () => "visitor-1",
      listConversations: async (visitorId) => {
        expect(visitorId).toBe("visitor-1");
        return [
          {
            id: "conversation-2",
            title: null,
            updatedAt: new Date("2026-01-02T00:00:00.000Z"),
          },
          {
            id: "conversation-1",
            title: null,
            updatedAt: new Date("2026-01-01T00:00:00.000Z"),
          },
        ];
      },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      conversations: [
        {
          id: "conversation-2",
          title: null,
          updatedAt: "2026-01-02T00:00:00.000Z",
        },
        {
          id: "conversation-1",
          title: null,
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });
});

describe("POST /api/conversations", () => {
  it("creates a Conversation for the current visitor", async () => {
    const response = await createPostConversationResponse({
      readVisitorId: () => "visitor-1",
      ensureVisitor: async (visitorId) => {
        expect(visitorId).toBe("visitor-1");
        return { id: "visitor-1" };
      },
      createConversation: async (visitorId) => {
        expect(visitorId).toBe("visitor-1");
        return { id: "conversation-1" };
      },
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: "conversation-1" });
  });

  it("rejects requests without a browser visitor ID", async () => {
    const response = await createPostConversationResponse({
      readVisitorId: () => undefined,
      ensureVisitor: async () => ({ id: "unused" }),
      createConversation: async () => ({ id: "unused" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Visitor ID is required" });
  });
});

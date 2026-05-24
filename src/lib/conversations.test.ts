import { describe, expect, it } from "vitest";

import { buildConversationTitleBackfill } from "./conversations";

describe("buildConversationTitleBackfill", () => {
  it("derives titles for untitled conversations from the first user message", () => {
    const titles = buildConversationTitleBackfill(
      [
        { id: "conversation-1", title: null },
        { id: "conversation-2", title: "Existing title" },
        { id: "conversation-3", title: null },
      ],
      [
        {
          conversationId: "conversation-1",
          content: "How do I deploy Olliv?",
        },
        {
          conversationId: "conversation-1",
          content: "Follow-up question",
        },
        {
          conversationId: "conversation-3",
          content: "Summarize this thread",
        },
      ],
    );

    expect(Object.fromEntries(titles)).toEqual({
      "conversation-1": "How do I deploy Olliv?",
      "conversation-3": "Summarize this thread",
    });
  });

  it("ignores conversations that already have a stored title", () => {
    const titles = buildConversationTitleBackfill(
      [{ id: "conversation-1", title: "Already named" }],
      [{ conversationId: "conversation-1", content: "Different text" }],
    );

    expect(titles.size).toBe(0);
  });
});

import { describe, expect, it } from "vitest";

import { deriveConversationTitleFromMessage } from "./conversation-title";

describe("deriveConversationTitleFromMessage", () => {
  it("uses the message text as the title", () => {
    expect(deriveConversationTitleFromMessage("How do I deploy Olliv?")).toBe(
      "How do I deploy Olliv?",
    );
  });

  it("collapses whitespace and newlines", () => {
    expect(
      deriveConversationTitleFromMessage("Line one\n\nLine two"),
    ).toBe("Line one Line two");
  });

  it("truncates long messages with an ellipsis", () => {
    const longMessage =
      "Explain the difference between SSE streaming and polling for chat applications in production";

    expect(deriveConversationTitleFromMessage(longMessage)).toBe(
      "Explain the difference between SSE streaming and polling fo…",
    );
  });

  it("falls back to New chat for empty content", () => {
    expect(deriveConversationTitleFromMessage("   \n  ")).toBe("New chat");
  });
});

const MAX_CONVERSATION_TITLE_LENGTH = 60;

export function deriveConversationTitleFromMessage(content: string): string {
  const normalized = content.trim().replace(/\s+/g, " ");

  if (!normalized) {
    return "New chat";
  }

  if (normalized.length <= MAX_CONVERSATION_TITLE_LENGTH) {
    return normalized;
  }

  return `${normalized.slice(0, MAX_CONVERSATION_TITLE_LENGTH - 1).trimEnd()}…`;
}

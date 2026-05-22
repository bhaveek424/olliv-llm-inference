import type { ChatMessage } from "@/lib/model-gateway/types";

export type StoredMessage = ChatMessage;

export type InferenceContextBudget = {
  maxCharacters: number;
};

export function buildInferenceContext(
  messages: StoredMessage[],
  budget: InferenceContextBudget,
): ChatMessage[] {
  if (messages.length === 0) {
    return [];
  }

  const newestUserIndex = findLastIndex(messages, (message) => message.role === "user");

  if (newestUserIndex === -1) {
    return trimMessagesToBudget(messages, budget.maxCharacters);
  }

  const newestUserMessage = messages[newestUserIndex];
  const selected: ChatMessage[] = [
    {
      role: newestUserMessage.role,
      content: newestUserMessage.content,
    },
  ];
  let usedCharacters = newestUserMessage.content.length;

  for (let index = messages.length - 2; index >= 0; index -= 1) {
    if (index === newestUserIndex) {
      continue;
    }

    const message = messages[index];
    const nextLength = usedCharacters + message.content.length;

    if (nextLength > budget.maxCharacters) {
      break;
    }

    selected.unshift({
      role: message.role,
      content: message.content,
    });
    usedCharacters = nextLength;
  }

  return selected;
}

function trimMessagesToBudget(messages: StoredMessage[], maxCharacters: number) {
  const selected: ChatMessage[] = [];
  let usedCharacters = 0;

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    const nextLength = usedCharacters + message.content.length;

    if (nextLength > maxCharacters) {
      break;
    }

    selected.unshift({
      role: message.role,
      content: message.content,
    });
    usedCharacters = nextLength;
  }

  return selected;
}

function findLastIndex<T>(
  items: T[],
  predicate: (item: T) => boolean,
) {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index])) {
      return index;
    }
  }

  return -1;
}

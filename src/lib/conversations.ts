import type { PrismaClient } from "@prisma/client";

import { deriveConversationTitleFromMessage } from "@/lib/conversation-title";

type ConversationRecord = {
  id: string;
  title: string | null;
  updatedAt: Date;
};

function hasStoredTitle(title: string | null | undefined) {
  return Boolean(title?.trim());
}

export function buildConversationTitleBackfill(
  conversations: Array<{ id: string; title: string | null }>,
  userMessages: Array<{ conversationId: string; content: string }>,
) {
  const untitledIds = new Set(
    conversations
      .filter((conversation) => !hasStoredTitle(conversation.title))
      .map((conversation) => conversation.id),
  );

  const titlesByConversationId = new Map<string, string>();

  for (const message of userMessages) {
    if (
      !untitledIds.has(message.conversationId) ||
      titlesByConversationId.has(message.conversationId)
    ) {
      continue;
    }

    titlesByConversationId.set(
      message.conversationId,
      deriveConversationTitleFromMessage(message.content),
    );
  }

  return titlesByConversationId;
}

async function backfillMissingConversationTitles(
  db: Pick<PrismaClient, "conversation" | "message">,
  conversations: ConversationRecord[],
) {
  const titlesByConversationId = buildConversationTitleBackfill(
    conversations,
    await db.message.findMany({
      where: {
        conversationId: {
          in: conversations
            .filter((conversation) => !hasStoredTitle(conversation.title))
            .map((conversation) => conversation.id),
        },
        role: "user",
      },
      orderBy: { createdAt: "asc" },
      select: {
        conversationId: true,
        content: true,
      },
    }),
  );

  if (titlesByConversationId.size === 0) {
    return conversations;
  }

  await Promise.all(
    [...titlesByConversationId.entries()].map(([conversationId, title]) =>
      db.conversation.update({
        where: { id: conversationId },
        data: { title },
      }),
    ),
  );

  return conversations.map((conversation) => {
    const title = titlesByConversationId.get(conversation.id);
    return title ? { ...conversation, title } : conversation;
  });
}

async function resolveConversationTitle(
  db: Pick<PrismaClient, "conversation" | "message">,
  conversationId: string,
  storedTitle: string | null,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
) {
  if (hasStoredTitle(storedTitle)) {
    return storedTitle!.trim();
  }

  const firstUserMessage = messages.find((message) => message.role === "user");

  if (!firstUserMessage) {
    return null;
  }

  const title = deriveConversationTitleFromMessage(firstUserMessage.content);

  await db.conversation.update({
    where: { id: conversationId },
    data: { title },
  });

  return title;
}

export async function createConversation(
  db: Pick<PrismaClient, "conversation">,
  visitorId: string,
) {
  return db.conversation.create({
    data: { visitorId },
    select: { id: true },
  });
}

export async function listConversations(
  db: Pick<PrismaClient, "conversation" | "message">,
  visitorId: string,
) {
  const conversations = await db.conversation.findMany({
    where: { visitorId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      updatedAt: true,
    },
  });

  return backfillMissingConversationTitles(db, conversations);
}

export async function createUserMessage(
  db: Pick<PrismaClient, "conversation" | "message">,
  conversationId: string,
  visitorId: string,
  content: string,
) {
  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, visitorId },
    select: { id: true, title: true },
  });

  if (!conversation) {
    return null;
  }

  const message = await db.message.create({
    data: {
      conversationId,
      role: "user",
      content,
    },
    select: {
      id: true,
      role: true,
      content: true,
      createdAt: true,
    },
  });

  await db.conversation.update({
    where: { id: conversationId },
    data: {
      updatedAt: message.createdAt,
      ...(hasStoredTitle(conversation.title)
        ? {}
        : { title: deriveConversationTitleFromMessage(content) }),
    },
  });

  return message;
}

export async function createAssistantMessage(
  db: Pick<PrismaClient, "conversation" | "message">,
  conversationId: string,
  visitorId: string,
  content: string,
) {
  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, visitorId },
    select: { id: true },
  });

  if (!conversation) {
    return null;
  }

  const message = await db.message.create({
    data: {
      conversationId,
      role: "assistant",
      content,
    },
    select: {
      id: true,
      role: true,
      content: true,
      createdAt: true,
    },
  });

  await db.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: message.createdAt },
  });

  return message;
}

export async function getConversationMessagesForVisitor(
  db: Pick<PrismaClient, "conversation">,
  conversationId: string,
  visitorId: string,
) {
  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, visitorId },
    select: {
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          content: true,
        },
      },
    },
  });

  if (!conversation) {
    return null;
  }

  return conversation.messages;
}

export async function getConversationWithMessages(
  db: Pick<PrismaClient, "conversation" | "message">,
  conversationId: string,
  visitorId: string,
) {
  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, visitorId },
    select: {
      id: true,
      title: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          content: true,
          createdAt: true,
        },
      },
    },
  });

  if (!conversation) {
    return null;
  }

  const title = await resolveConversationTitle(
    db,
    conversation.id,
    conversation.title,
    conversation.messages,
  );

  return {
    id: conversation.id,
    title,
    messages: conversation.messages,
  };
}

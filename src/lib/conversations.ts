import type { PrismaClient } from "@prisma/client";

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
  db: Pick<PrismaClient, "conversation">,
  visitorId: string,
) {
  return db.conversation.findMany({
    where: { visitorId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      updatedAt: true,
    },
  });
}

export async function createUserMessage(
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
    data: { updatedAt: message.createdAt },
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
  db: Pick<PrismaClient, "conversation">,
  conversationId: string,
  visitorId: string,
) {
  return db.conversation.findFirst({
    where: { id: conversationId, visitorId },
    select: {
      id: true,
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
}

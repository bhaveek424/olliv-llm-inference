import { getConversationWithMessages } from "@/lib/conversations";
import { db } from "@/lib/db";
import { readVisitorIdFromRequest } from "@/lib/visitor";

type MessageRecord = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
};

export type GetConversationDependencies = {
  readVisitorId: () => Promise<string | undefined>;
  getConversationWithMessages: (
    conversationId: string,
    visitorId: string,
  ) => Promise<{ id: string; title: string | null; messages: MessageRecord[] } | null>;
};

function serializeMessage(message: MessageRecord) {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  };
}

export async function createGetConversationResponse(
  params: { conversationId: string },
  dependencies: GetConversationDependencies,
) {
  const visitorId = await dependencies.readVisitorId();

  if (!visitorId) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  const conversation = await dependencies.getConversationWithMessages(
    params.conversationId,
    visitorId,
  );

  if (!conversation) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  return Response.json({
    id: conversation.id,
    title: conversation.title,
    messages: conversation.messages.map(serializeMessage),
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  return createGetConversationResponse(
    { conversationId: id },
    {
      readVisitorId: async () => readVisitorIdFromRequest(request),
      getConversationWithMessages: (conversationId, visitorId) =>
        getConversationWithMessages(db, conversationId, visitorId),
    },
  );
}

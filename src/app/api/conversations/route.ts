import { createConversation, listConversations } from "@/lib/conversations";
import { db } from "@/lib/db";
import {
  ensureVisitor,
  readVisitorIdFromRequest,
} from "@/lib/visitor";

export type PostConversationDependencies = {
  readVisitorId: () => string | undefined;
  ensureVisitor: (visitorId: string) => Promise<{ id: string }>;
  createConversation: (visitorId: string) => Promise<{ id: string }>;
};

export type GetConversationsDependencies = {
  readVisitorId: () => Promise<string | undefined>;
  listConversations: (visitorId: string) => Promise<
    Array<{
      id: string;
      title: string | null;
      updatedAt: Date;
    }>
  >;
};

export async function createGetConversationsResponse(
  dependencies: GetConversationsDependencies,
) {
  const visitorId = await dependencies.readVisitorId();

  if (!visitorId) {
    return Response.json({ conversations: [] });
  }

  const conversations = await dependencies.listConversations(visitorId);

  return Response.json({
    conversations: conversations.map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      updatedAt: conversation.updatedAt.toISOString(),
    })),
  });
}

export async function createPostConversationResponse(
  dependencies: PostConversationDependencies,
) {
  const visitorId = dependencies.readVisitorId();

  if (!visitorId) {
    return Response.json({ error: "Visitor ID is required" }, { status: 400 });
  }

  const visitor = await dependencies.ensureVisitor(visitorId);
  const conversation = await dependencies.createConversation(visitor.id);

  return Response.json({ id: conversation.id }, { status: 201 });
}

export async function GET(request: Request) {
  return createGetConversationsResponse({
    readVisitorId: async () => readVisitorIdFromRequest(request),
    listConversations: (visitorId) => listConversations(db, visitorId),
  });
}

export async function POST(request: Request) {
  return createPostConversationResponse({
    readVisitorId: () => readVisitorIdFromRequest(request),
    ensureVisitor: (visitorId) => ensureVisitor(db, visitorId),
    createConversation: (visitorId) => createConversation(db, visitorId),
  });
}

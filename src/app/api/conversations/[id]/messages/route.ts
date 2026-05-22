import { z } from "zod";

import { createUserMessage } from "@/lib/conversations";
import { db } from "@/lib/db";
import { readVisitorIdFromRequest } from "@/lib/visitor";

const createMessageSchema = z.object({
  content: z.string().trim().min(1),
});

type MessageRecord = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
};

export type PostMessageDependencies = {
  readVisitorId: () => Promise<string | undefined>;
  createUserMessage: (
    conversationId: string,
    visitorId: string,
    content: string,
  ) => Promise<MessageRecord | null>;
};

function serializeMessage(message: MessageRecord) {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  };
}

export async function createPostMessageResponse(
  params: { conversationId: string },
  body: unknown,
  dependencies: PostMessageDependencies,
) {
  const parsed = createMessageSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Message content is required" }, { status: 400 });
  }

  const visitorId = await dependencies.readVisitorId();

  if (!visitorId) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  const message = await dependencies.createUserMessage(
    params.conversationId,
    visitorId,
    parsed.data.content,
  );

  if (!message) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  return Response.json({ message: serializeMessage(message) }, { status: 201 });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  return createPostMessageResponse(
    { conversationId: id },
    await request.json(),
    {
      readVisitorId: async () => readVisitorIdFromRequest(request),
      createUserMessage: (conversationId, visitorId, content) =>
        createUserMessage(db, conversationId, visitorId, content),
    },
  );
}

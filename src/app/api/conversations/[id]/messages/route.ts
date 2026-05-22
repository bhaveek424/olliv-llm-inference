import { z } from "zod";

import {
  type ChatInferenceDependencies,
  createChatInferenceStream,
} from "@/lib/chat-inference";
import {
  createAssistantMessage,
  createUserMessage,
  getConversationMessagesForVisitor,
} from "@/lib/conversations";
import { db } from "@/lib/db";
import {
  completeInference,
  failInference,
  startInference,
} from "@/lib/inferences";
import { loadModelGatewayConfig } from "@/lib/model-gateway/config";
import { createDefaultModelGateway } from "@/lib/model-gateway/create-default-gateway";
import { readVisitorIdFromRequest } from "@/lib/visitor";

const createMessageSchema = z.object({
  content: z.string().trim().min(1),
});

export type PostChatDependencies = ChatInferenceDependencies & {
  readVisitorId: () => Promise<string | undefined>;
};

export async function parseRequestJsonBody(request: Request) {
  try {
    return { body: await request.json() };
  } catch {
    return {
      error: Response.json({ error: "Invalid JSON body" }, { status: 400 }),
    };
  }
}

export async function createPostChatResponse(
  params: { conversationId: string },
  body: unknown,
  dependencies: PostChatDependencies,
) {
  const parsed = createMessageSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Message content is required" }, { status: 400 });
  }

  const visitorId = await dependencies.readVisitorId();

  if (!visitorId) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  const stream = createChatInferenceStream(
    {
      conversationId: params.conversationId,
      visitorId,
      content: parsed.data.content,
    },
    dependencies,
  );

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function createPostChatDependencies(
  request: Request,
  modelGateway: ChatInferenceDependencies["modelGateway"],
): PostChatDependencies {
  const config = loadModelGatewayConfig();

  return {
    readVisitorId: async () => readVisitorIdFromRequest(request),
    contextBudget: { maxCharacters: config.inferenceContextMaxCharacters },
    modelGateway,
    createUserMessage: (conversationId, visitorId, content) =>
      createUserMessage(db, conversationId, visitorId, content),
    getConversationMessages: (conversationId, visitorId) =>
      getConversationMessagesForVisitor(db, conversationId, visitorId),
    startInference: (input) => startInference(db, input),
    createAssistantMessage: (conversationId, visitorId, content) =>
      createAssistantMessage(db, conversationId, visitorId, content),
    completeInference: (input) => completeInference(db, input),
    failInference: (input) => failInference(db, input),
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const parsedBody = await parseRequestJsonBody(request);

  if ("error" in parsedBody && parsedBody.error) {
    return parsedBody.error;
  }

  let modelGateway;

  try {
    modelGateway = createDefaultModelGateway();
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Model Gateway is not configured",
      },
      { status: 503 },
    );
  }

  const { id } = await context.params;

  return createPostChatResponse(
    { conversationId: id },
    parsedBody.body,
    createPostChatDependencies(request, modelGateway),
  );
}

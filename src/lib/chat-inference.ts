import { buildInferenceContext, type InferenceContextBudget } from "@/lib/inference-context";
import type { ModelGateway } from "@/lib/model-gateway/types";
import { encodeSseEvent } from "@/lib/sse";

export type ChatMessageRecord = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
};

export type ChatInferenceDependencies = {
  createUserMessage: (
    conversationId: string,
    visitorId: string,
    content: string,
  ) => Promise<ChatMessageRecord | null>;
  getConversationMessages: (
    conversationId: string,
    visitorId: string,
  ) => Promise<Array<{ role: "user" | "assistant"; content: string }> | null>;
  contextBudget: InferenceContextBudget;
  modelGateway: ModelGateway;
  startInference: (input: {
    conversationId: string;
    modelGateway: string;
    modelPublisher: string;
    modelId: string;
  }) => Promise<{ id: string }>;
  createAssistantMessage: (
    conversationId: string,
    visitorId: string,
    content: string,
  ) => Promise<ChatMessageRecord | null>;
  completeInference: (input: {
    inferenceId: string;
    assistantMessageId: string;
    completedAt: Date;
  }) => Promise<void>;
  failInference: (input: { inferenceId: string; failedAt?: Date }) => Promise<void>;
};

function serializeMessage(message: ChatMessageRecord) {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  };
}

export function createChatInferenceStream(
  params: {
    conversationId: string;
    visitorId: string;
    content: string;
  },
  dependencies: ChatInferenceDependencies,
) {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let inferenceId: string | undefined;

      async function emitError(error: unknown) {
        if (inferenceId) {
          await dependencies.failInference({ inferenceId });
        }

        controller.enqueue(
          encoder.encode(
            encodeSseEvent("error", {
              error:
                error instanceof Error
                  ? error.message
                  : "Inference failed unexpectedly",
            }),
          ),
        );
        controller.close();
      }

      try {
        const userMessage = await dependencies.createUserMessage(
          params.conversationId,
          params.visitorId,
          params.content,
        );

        if (!userMessage) {
          controller.enqueue(
            encoder.encode(
              encodeSseEvent("error", { error: "Conversation not found" }),
            ),
          );
          controller.close();
          return;
        }

        controller.enqueue(
          encoder.encode(
            encodeSseEvent("user_message", {
              message: serializeMessage(userMessage),
            }),
          ),
        );

        const conversationMessages = await dependencies.getConversationMessages(
          params.conversationId,
          params.visitorId,
        );

        if (!conversationMessages) {
          controller.enqueue(
            encoder.encode(
              encodeSseEvent("error", { error: "Conversation not found" }),
            ),
          );
          controller.close();
          return;
        }

        const inferenceContext = buildInferenceContext(
          conversationMessages,
          dependencies.contextBudget,
        );
        const inferenceResult =
          await dependencies.modelGateway.streamChatInference(inferenceContext);
        const inference = await dependencies.startInference({
          conversationId: params.conversationId,
          modelGateway: inferenceResult.metadata.modelGateway,
          modelPublisher: inferenceResult.metadata.modelPublisher,
          modelId: inferenceResult.metadata.modelId,
        });
        inferenceId = inference.id;

        let assistantContent = "";

        for await (const chunk of inferenceResult.stream) {
          assistantContent += chunk;
          controller.enqueue(
            encoder.encode(
              encodeSseEvent("text_delta", { delta: chunk }),
            ),
          );
        }

        const assistantMessage = await dependencies.createAssistantMessage(
          params.conversationId,
          params.visitorId,
          assistantContent,
        );

        if (!assistantMessage) {
          await emitError(new Error("Conversation not found"));
          return;
        }

        await dependencies.completeInference({
          inferenceId: inference.id,
          assistantMessageId: assistantMessage.id,
          completedAt: assistantMessage.createdAt,
        });
        inferenceId = undefined;

        controller.enqueue(
          encoder.encode(
            encodeSseEvent("assistant_message", {
              message: serializeMessage(assistantMessage),
              inference: {
                id: inference.id,
                modelGateway: inferenceResult.metadata.modelGateway,
                modelPublisher: inferenceResult.metadata.modelPublisher,
                modelId: inferenceResult.metadata.modelId,
              },
            }),
          ),
        );
        controller.close();
      } catch (error) {
        await emitError(error);
      }
    },
  });
}

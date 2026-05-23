import { buildInferenceContext, type InferenceContextBudget } from "@/lib/inference-context";
import {
  createInferenceId,
  dispatchInferenceTelemetry,
  type InferenceTelemetryClient,
  type InferenceTelemetryContext,
} from "@/lib/inference-telemetry";
import type { ModelGateway, ModelGatewayMetadata } from "@/lib/model-gateway/types";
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
  plannedModelMetadata: ModelGatewayMetadata;
  inferenceTelemetry: InferenceTelemetryClient;
  createInferenceId?: () => string;
  createAssistantMessage: (
    conversationId: string,
    visitorId: string,
    content: string,
  ) => Promise<ChatMessageRecord | null>;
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
      let telemetryContext: InferenceTelemetryContext | undefined;

      function resolveTelemetryContext(): InferenceTelemetryContext | undefined {
        if (!inferenceId) {
          return undefined;
        }

        return (
          telemetryContext ?? {
            inferenceId,
            conversationId: params.conversationId,
            modelGateway: dependencies.plannedModelMetadata.modelGateway,
            modelPublisher: dependencies.plannedModelMetadata.modelPublisher,
            modelId: dependencies.plannedModelMetadata.modelId,
          }
        );
      }

      async function emitError(error: unknown) {
        const failureContext = resolveTelemetryContext();

        if (failureContext) {
          dispatchInferenceTelemetry(
            dependencies.inferenceTelemetry.emitFailed({
              context: failureContext,
              error,
            }),
          );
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
        const startedAt = Date.now();
        inferenceId = (dependencies.createInferenceId ?? createInferenceId)();
        const inferenceResult =
          await dependencies.modelGateway.streamChatInference(inferenceContext);
        telemetryContext = {
          inferenceId,
          conversationId: params.conversationId,
          modelGateway: inferenceResult.metadata.modelGateway,
          modelPublisher: inferenceResult.metadata.modelPublisher,
          modelId: inferenceResult.metadata.modelId,
        };

        dispatchInferenceTelemetry(
          dependencies.inferenceTelemetry.emitStarted(
            telemetryContext,
            new Date(startedAt),
            { content: params.content },
          ),
        );

        let assistantContent = "";
        let firstTokenAt: number | undefined;

        for await (const chunk of inferenceResult.stream) {
          if (firstTokenAt === undefined) {
            firstTokenAt = Date.now();
            dispatchInferenceTelemetry(
              dependencies.inferenceTelemetry.emitFirstToken({
                context: telemetryContext,
                timeToFirstTokenMs: firstTokenAt - startedAt,
                occurredAt: new Date(firstTokenAt),
              }),
            );
          }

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

        const completedAt = Date.now();

        dispatchInferenceTelemetry(
          dependencies.inferenceTelemetry.emitCompleted({
            context: telemetryContext,
            assistantMessageId: assistantMessage.id,
            latencyMs: completedAt - startedAt,
            occurredAt: assistantMessage.createdAt,
            outputContent: assistantContent,
          }),
        );

        const completedInferenceId = inferenceId;
        inferenceId = undefined;

        controller.enqueue(
          encoder.encode(
            encodeSseEvent("assistant_message", {
              message: serializeMessage(assistantMessage),
              inference: {
                id: completedInferenceId,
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

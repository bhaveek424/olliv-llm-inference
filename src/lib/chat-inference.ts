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

async function* iterateWithAbortSignal<T>(
  source: AsyncIterable<T>,
  signal?: AbortSignal,
): AsyncGenerator<T> {
  if (!signal) {
    yield* source;
    return;
  }

  const iterator = source[Symbol.asyncIterator]();

  while (true) {
    if (signal.aborted) {
      await iterator.return?.();
      return;
    }

    const nextResult = await Promise.race([
      iterator.next(),
      new Promise<IteratorResult<T>>((resolve) => {
        if (signal.aborted) {
          resolve({ done: true, value: undefined as T | undefined });
          return;
        }

        signal.addEventListener(
          "abort",
          () => {
            resolve({ done: true, value: undefined as T | undefined });
          },
          { once: true },
        );
      }),
    ]);

    if (signal.aborted || nextResult.done) {
      await iterator.return?.();
      return;
    }

    yield nextResult.value;
  }
}

function isAbortError(error: unknown) {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

export function createChatInferenceStream(
  params: {
    conversationId: string;
    visitorId: string;
    content: string;
    signal?: AbortSignal;
  },
  dependencies: ChatInferenceDependencies,
) {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let inferenceId: string | undefined;
      let telemetryContext: InferenceTelemetryContext | undefined;
      let startedAt = 0;
      let assistantContent = "";
      let cancellationHandled = false;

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

      async function handleCancellation() {
        if (cancellationHandled) {
          return;
        }

        cancellationHandled = true;
        const context = resolveTelemetryContext();

        if (!context) {
          controller.close();
          return;
        }

        const cancelledAt = Date.now();
        let assistantMessageId: string | undefined;

        if (assistantContent.length > 0) {
          const assistantMessage = await dependencies.createAssistantMessage(
            params.conversationId,
            params.visitorId,
            assistantContent,
          );

          if (assistantMessage) {
            assistantMessageId = assistantMessage.id;

            controller.enqueue(
              encoder.encode(
                encodeSseEvent("assistant_message", {
                  message: serializeMessage(assistantMessage),
                  inference: {
                    id: context.inferenceId,
                    modelGateway: context.modelGateway,
                    modelPublisher: context.modelPublisher,
                    modelId: context.modelId,
                  },
                  cancelled: true,
                }),
              ),
            );
          }
        }

        dispatchInferenceTelemetry(
          dependencies.inferenceTelemetry.emitCancelled({
            context,
            latencyMs: cancelledAt - startedAt,
            occurredAt: new Date(cancelledAt),
            assistantMessageId,
            outputContent: assistantContent || undefined,
          }),
        );

        controller.close();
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

      const onAbort = () => {
        void handleCancellation();
      };

      params.signal?.addEventListener("abort", onAbort, { once: true });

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

        if (params.signal?.aborted) {
          await handleCancellation();
          return;
        }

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

        if (params.signal?.aborted) {
          await handleCancellation();
          return;
        }

        const inferenceContext = buildInferenceContext(
          conversationMessages,
          dependencies.contextBudget,
        );
        startedAt = Date.now();
        inferenceId = (dependencies.createInferenceId ?? createInferenceId)();
        telemetryContext = {
          inferenceId,
          conversationId: params.conversationId,
          modelGateway: dependencies.plannedModelMetadata.modelGateway,
          modelPublisher: dependencies.plannedModelMetadata.modelPublisher,
          modelId: dependencies.plannedModelMetadata.modelId,
        };

        dispatchInferenceTelemetry(
          dependencies.inferenceTelemetry.emitStarted(
            telemetryContext,
            new Date(startedAt),
            { content: params.content },
          ),
        );

        const inferenceResult = await dependencies.modelGateway.streamChatInference(
          inferenceContext,
          { signal: params.signal },
        );

        if (cancellationHandled) {
          return;
        }

        if (params.signal?.aborted) {
          await handleCancellation();
          return;
        }

        telemetryContext = {
          inferenceId,
          conversationId: params.conversationId,
          modelGateway: inferenceResult.metadata.modelGateway,
          modelPublisher: inferenceResult.metadata.modelPublisher,
          modelId: inferenceResult.metadata.modelId,
        };

        let firstTokenAt: number | undefined;

        for await (const chunk of iterateWithAbortSignal(
          inferenceResult.stream,
          params.signal,
        )) {
          if (params.signal?.aborted || cancellationHandled) {
            await handleCancellation();
            return;
          }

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

        if (params.signal?.aborted || cancellationHandled) {
          if (!cancellationHandled) {
            await handleCancellation();
          }
          return;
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
        if (params.signal?.aborted || isAbortError(error) || cancellationHandled) {
          if (!cancellationHandled) {
            await handleCancellation();
          }
          return;
        }

        await emitError(error);
      } finally {
        params.signal?.removeEventListener("abort", onAbort);
      }
    },
  });
}

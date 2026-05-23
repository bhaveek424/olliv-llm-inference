import { randomUUID } from "node:crypto";

import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";
import { buildTelemetryPreview } from "@/lib/telemetry-redaction";

export type InferenceTelemetryContext = {
  inferenceId: string;
  conversationId: string;
  modelGateway: string;
  modelPublisher: string;
  modelId: string;
};

export type InferenceTelemetryClient = {
  emitStarted: (
    context: InferenceTelemetryContext,
    occurredAt?: Date,
    input?: { content: string },
  ) => Promise<void>;
  emitFirstToken: (input: {
    context: InferenceTelemetryContext;
    timeToFirstTokenMs: number;
    occurredAt?: Date;
  }) => Promise<void>;
  emitCompleted: (input: {
    context: InferenceTelemetryContext;
    assistantMessageId: string;
    latencyMs: number;
    occurredAt?: Date;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    outputContent?: string;
  }) => Promise<void>;
  emitFailed: (input: {
    context: InferenceTelemetryContext;
    error: unknown;
    occurredAt?: Date;
  }) => Promise<void>;
  emitCancelled: (input: {
    context: InferenceTelemetryContext;
    latencyMs: number;
    occurredAt?: Date;
    assistantMessageId?: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    outputContent?: string;
  }) => Promise<void>;
};

export function createInferenceTelemetry(deps: {
  deliver: (payload: InferenceLifecycleEventPayload) => Promise<void>;
}): InferenceTelemetryClient {
  return {
    async emitStarted(context, occurredAt = new Date(), input) {
      const inputPreviewFields = input
        ? (() => {
            const { preview, redaction } = buildTelemetryPreview(input.content);

            return {
              inputPreview: preview,
              inputRedaction: redaction,
            };
          })()
        : {};

      await deps.deliver({
        schemaVersion: 1,
        eventId: randomUUID(),
        eventType: "inference.started",
        inferenceId: context.inferenceId,
        conversationId: context.conversationId,
        occurredAt: occurredAt.toISOString(),
        modelGateway: context.modelGateway,
        modelPublisher: context.modelPublisher,
        modelId: context.modelId,
        ...inputPreviewFields,
      });
    },
    async emitFirstToken({ context, timeToFirstTokenMs, occurredAt = new Date() }) {
      await deps.deliver({
        schemaVersion: 1,
        eventId: randomUUID(),
        eventType: "inference.first_token",
        inferenceId: context.inferenceId,
        conversationId: context.conversationId,
        occurredAt: occurredAt.toISOString(),
        modelGateway: context.modelGateway,
        modelPublisher: context.modelPublisher,
        modelId: context.modelId,
        timeToFirstTokenMs,
      });
    },
    async emitCompleted({
      context,
      assistantMessageId,
      latencyMs,
      occurredAt = new Date(),
      inputTokens,
      outputTokens,
      totalTokens,
      outputContent,
    }) {
      const outputPreviewFields = outputContent
        ? (() => {
            const { preview, redaction } = buildTelemetryPreview(outputContent);

            return {
              outputPreview: preview,
              outputRedaction: redaction,
            };
          })()
        : {};

      await deps.deliver({
        schemaVersion: 1,
        eventId: randomUUID(),
        eventType: "inference.completed",
        inferenceId: context.inferenceId,
        conversationId: context.conversationId,
        occurredAt: occurredAt.toISOString(),
        modelGateway: context.modelGateway,
        modelPublisher: context.modelPublisher,
        modelId: context.modelId,
        assistantMessageId,
        latencyMs,
        inputTokens,
        outputTokens,
        totalTokens,
        ...outputPreviewFields,
      });
    },
    async emitFailed({ context, error, occurredAt = new Date() }) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Inference failed unexpectedly";
      const errorType =
        error instanceof Error ? error.constructor.name : "UnknownError";
      const { preview, redaction } = buildTelemetryPreview(errorMessage);

      await deps.deliver({
        schemaVersion: 1,
        eventId: randomUUID(),
        eventType: "inference.failed",
        inferenceId: context.inferenceId,
        conversationId: context.conversationId,
        occurredAt: occurredAt.toISOString(),
        modelGateway: context.modelGateway,
        modelPublisher: context.modelPublisher,
        modelId: context.modelId,
        errorType,
        errorPreview: preview,
        errorRedaction: redaction,
      });
    },
    async emitCancelled({
      context,
      latencyMs,
      occurredAt = new Date(),
      assistantMessageId,
      inputTokens,
      outputTokens,
      totalTokens,
      outputContent,
    }) {
      const outputPreviewFields = outputContent
        ? (() => {
            const { preview, redaction } = buildTelemetryPreview(outputContent);

            return {
              outputPreview: preview,
              outputRedaction: redaction,
            };
          })()
        : {};

      await deps.deliver({
        schemaVersion: 1,
        eventId: randomUUID(),
        eventType: "inference.cancelled",
        inferenceId: context.inferenceId,
        conversationId: context.conversationId,
        occurredAt: occurredAt.toISOString(),
        modelGateway: context.modelGateway,
        modelPublisher: context.modelPublisher,
        modelId: context.modelId,
        latencyMs,
        assistantMessageId,
        inputTokens,
        outputTokens,
        totalTokens,
        ...outputPreviewFields,
      });
    },
  };
}

export function createInferenceId() {
  return randomUUID();
}

export function dispatchInferenceTelemetry(
  telemetry: Promise<void>,
  onError?: (error: unknown) => void,
) {
  void telemetry.catch((error) => {
    if (onError) {
      onError(error);
      return;
    }

    console.error("Inference telemetry delivery failed", error);
  });
}

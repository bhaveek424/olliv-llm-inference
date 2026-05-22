import { randomUUID } from "node:crypto";

import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";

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
  }) => Promise<void>;
};

export function createInferenceTelemetry(deps: {
  deliver: (payload: InferenceLifecycleEventPayload) => Promise<void>;
}): InferenceTelemetryClient {
  return {
    async emitStarted(context, occurredAt = new Date()) {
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
    }) {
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

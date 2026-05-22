import { z } from "zod";

export const INFERENCE_LIFECYCLE_EVENT_SCHEMA_VERSION = 1;

const sharedLifecycleFields = {
  schemaVersion: z.literal(INFERENCE_LIFECYCLE_EVENT_SCHEMA_VERSION),
  eventId: z.string().min(1),
  inferenceId: z.string().min(1),
  conversationId: z.string().min(1),
  occurredAt: z.iso.datetime(),
  modelGateway: z.string().min(1),
  modelPublisher: z.string().min(1),
  modelId: z.string().min(1),
};

const inferenceStartedLifecycleEventSchema = z
  .object({
    ...sharedLifecycleFields,
    eventType: z.literal("inference.started"),
  })
  .passthrough();

const inferenceFirstTokenLifecycleEventSchema = z
  .object({
    ...sharedLifecycleFields,
    eventType: z.literal("inference.first_token"),
    timeToFirstTokenMs: z.number().int().nonnegative(),
  })
  .passthrough();

const inferenceCompletedLifecycleEventSchema = z
  .object({
    ...sharedLifecycleFields,
    eventType: z.literal("inference.completed"),
    assistantMessageId: z.string().min(1),
    latencyMs: z.number().int().nonnegative(),
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    totalTokens: z.number().int().nonnegative().optional(),
  })
  .passthrough();

export const inferenceLifecycleEventSchema = z.discriminatedUnion("eventType", [
  inferenceStartedLifecycleEventSchema,
  inferenceFirstTokenLifecycleEventSchema,
  inferenceCompletedLifecycleEventSchema,
]);

export type InferenceLifecycleEventPayload = z.infer<
  typeof inferenceLifecycleEventSchema
>;

export function parseInferenceLifecycleEventPayload(payload: unknown) {
  return inferenceLifecycleEventSchema.safeParse(payload);
}

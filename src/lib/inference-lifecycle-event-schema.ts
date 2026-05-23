import { z } from "zod";

export const INFERENCE_LIFECYCLE_EVENT_SCHEMA_VERSION = 1;

const redactionMetadataSchema = z.object({
  applied: z.boolean(),
  matchedCategories: z.array(
    z.enum(["email", "phone", "credit_card", "ssn", "api_key"]),
  ),
});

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
    inputPreview: z.string().optional(),
    inputRedaction: redactionMetadataSchema.optional(),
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
    outputPreview: z.string().optional(),
    outputRedaction: redactionMetadataSchema.optional(),
  })
  .passthrough();

const inferenceFailedLifecycleEventSchema = z
  .object({
    ...sharedLifecycleFields,
    eventType: z.literal("inference.failed"),
    errorType: z.string().min(1),
    errorPreview: z.string(),
    errorRedaction: redactionMetadataSchema.optional(),
  })
  .passthrough();

const inferenceCancelledLifecycleEventSchema = z
  .object({
    ...sharedLifecycleFields,
    eventType: z.literal("inference.cancelled"),
    latencyMs: z.number().int().nonnegative(),
    assistantMessageId: z.string().min(1).optional(),
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    totalTokens: z.number().int().nonnegative().optional(),
    outputPreview: z.string().optional(),
    outputRedaction: redactionMetadataSchema.optional(),
  })
  .passthrough();

export const inferenceLifecycleEventSchema = z.discriminatedUnion("eventType", [
  inferenceStartedLifecycleEventSchema,
  inferenceFirstTokenLifecycleEventSchema,
  inferenceCompletedLifecycleEventSchema,
  inferenceFailedLifecycleEventSchema,
  inferenceCancelledLifecycleEventSchema,
]);

export type InferenceLifecycleEventPayload = z.infer<
  typeof inferenceLifecycleEventSchema
>;

export function parseInferenceLifecycleEventPayload(payload: unknown) {
  return inferenceLifecycleEventSchema.safeParse(payload);
}

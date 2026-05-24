import { Prisma, type PrismaClient } from "@prisma/client";

import {
  parseInferenceLifecycleEventPayload,
  type InferenceLifecycleEventPayload,
} from "@/lib/inference-lifecycle-event-schema";
import {
  INFERENCE_LIFECYCLE_KNOWN_PAYLOAD_KEYS,
  sanitizeInferenceLifecycleEventForStorage,
} from "@/lib/telemetry-redaction";

export type IngestInferenceLifecycleEventResult =
  | { status: "created"; eventId: string }
  | { status: "duplicate"; eventId: string };

export class InvalidInferenceLifecycleEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidInferenceLifecycleEventError";
  }
}

type IngestDb = Pick<PrismaClient, "inferenceEvent" | "inference">;

export async function ingestInferenceLifecycleEvent(
  db: IngestDb,
  payload: unknown,
): Promise<IngestInferenceLifecycleEventResult> {
  const parsed = parseInferenceLifecycleEventPayload(payload);

  if (!parsed.success) {
    throw new InvalidInferenceLifecycleEventError("Invalid lifecycle event payload");
  }

  const event = sanitizeInferenceLifecycleEventForStorage(parsed.data);
  const occurredAt = new Date(event.occurredAt);

  const existingEvent = await db.inferenceEvent.findUnique({
    where: { eventId: event.eventId },
    select: { id: true },
  });

  if (existingEvent) {
    return { status: "duplicate", eventId: event.eventId };
  }

  await prepareInferenceRowForEvent(db, event, occurredAt);

  try {
    await db.inferenceEvent.create({
      data: {
        eventId: event.eventId,
        inferenceId: event.inferenceId,
        eventType: event.eventType,
        schemaVersion: event.schemaVersion,
        payload: event as Prisma.InputJsonValue,
        occurredAt,
      },
    });
  } catch (error) {
    if (isInferenceEventIdConflict(error)) {
      return { status: "duplicate", eventId: event.eventId };
    }

    throw error;
  }

  switch (event.eventType) {
    case "inference.started":
      break;
    case "inference.first_token":
      await updateFirstTokenInference(db, event, occurredAt);
      break;
    case "inference.completed":
      await updateCompletedInference(db, event, occurredAt);
      break;
    case "inference.failed":
      await updateFailedInference(db, event, occurredAt);
      break;
    case "inference.cancelled":
      await updateCancelledInference(db, event, occurredAt);
      break;
  }

  return { status: "created", eventId: event.eventId };
}

async function prepareInferenceRowForEvent(
  db: IngestDb,
  event: InferenceLifecycleEventPayload,
  occurredAt: Date,
) {
  if (event.eventType === "inference.started") {
    await upsertStartedInference(db, event, occurredAt);
    return;
  }

  await ensureInferenceExists(db, event, occurredAt);
}

async function upsertStartedInference(
  db: IngestDb,
  event: InferenceLifecycleEventPayload,
  occurredAt: Date,
) {
  const existing = await db.inference.findUnique({
    where: { id: event.inferenceId },
    select: { id: true },
  });

  const metadata = await buildMergedMetadataUpdate(
    db,
    event.inferenceId,
    event,
  );

  if (existing) {
    await db.inference.update({
      where: { id: event.inferenceId },
      data: {
        conversationId: event.conversationId,
        modelGateway: event.modelGateway,
        modelPublisher: event.modelPublisher,
        modelId: event.modelId,
        status: "in_progress",
        startedAt: occurredAt,
        metadata,
      },
    });
    return;
  }

  await db.inference.create({
    data: {
      id: event.inferenceId,
      conversationId: event.conversationId,
      modelGateway: event.modelGateway,
      modelPublisher: event.modelPublisher,
      modelId: event.modelId,
      status: "in_progress",
      startedAt: occurredAt,
      metadata,
    },
  });
}

async function updateFirstTokenInference(
  db: IngestDb,
  event: Extract<
    InferenceLifecycleEventPayload,
    { eventType: "inference.first_token" }
  >,
  occurredAt: Date,
) {
  const metadata = await buildMergedMetadataUpdate(
    db,
    event.inferenceId,
    event,
  );

  await db.inference.update({
    where: { id: event.inferenceId },
    data: {
      firstTokenAt: occurredAt,
      timeToFirstTokenMs: event.timeToFirstTokenMs,
      ...(metadata === undefined ? {} : { metadata }),
    },
  });
}

async function updateCompletedInference(
  db: IngestDb,
  event: Extract<
    InferenceLifecycleEventPayload,
    { eventType: "inference.completed" }
  >,
  occurredAt: Date,
) {
  await db.inference.update({
    where: { id: event.inferenceId },
    data: {
      status: "completed",
      completedAt: occurredAt,
      assistantMessageId: event.assistantMessageId,
      latencyMs: event.latencyMs,
      inputTokens: event.inputTokens,
      outputTokens: event.outputTokens,
      totalTokens: event.totalTokens,
      metadata: await buildMergedMetadataUpdate(db, event.inferenceId, event),
    },
  });
}

async function updateFailedInference(
  db: IngestDb,
  event: Extract<
    InferenceLifecycleEventPayload,
    { eventType: "inference.failed" }
  >,
  occurredAt: Date,
) {
  await db.inference.update({
    where: { id: event.inferenceId },
    data: {
      status: "failed",
      completedAt: occurredAt,
      metadata: await buildMergedMetadataUpdate(db, event.inferenceId, event),
    },
  });
}

async function updateCancelledInference(
  db: IngestDb,
  event: Extract<
    InferenceLifecycleEventPayload,
    { eventType: "inference.cancelled" }
  >,
  occurredAt: Date,
) {
  await db.inference.update({
    where: { id: event.inferenceId },
    data: {
      status: "cancelled",
      completedAt: occurredAt,
      latencyMs: event.latencyMs,
      assistantMessageId: event.assistantMessageId,
      inputTokens: event.inputTokens,
      outputTokens: event.outputTokens,
      totalTokens: event.totalTokens,
      metadata: await buildMergedMetadataUpdate(db, event.inferenceId, event),
    },
  });
}

async function ensureInferenceExists(
  db: IngestDb,
  event: InferenceLifecycleEventPayload,
  occurredAt: Date,
) {
  const existing = await db.inference.findUnique({
    where: { id: event.inferenceId },
    select: { id: true },
  });

  if (existing) {
    return;
  }

  await db.inference.create({
    data: {
      id: event.inferenceId,
      conversationId: event.conversationId,
      modelGateway: event.modelGateway,
      modelPublisher: event.modelPublisher,
      modelId: event.modelId,
      status: "in_progress",
      startedAt: occurredAt,
    },
  });
}

const knownPayloadKeys = INFERENCE_LIFECYCLE_KNOWN_PAYLOAD_KEYS;

const telemetryPreviewMetadataKeys = [
  "inputPreview",
  "inputRedaction",
  "outputPreview",
  "outputRedaction",
  "errorPreview",
  "errorRedaction",
  "errorType",
] as const;

function extractMetadata(event: Record<string, unknown>) {
  const metadata = Object.fromEntries(
    Object.entries(event).filter(([key]) => !knownPayloadKeys.has(key)),
  );

  return Object.keys(metadata).length > 0
    ? (metadata as Prisma.InputJsonValue)
    : undefined;
}

function extractTelemetryPreviewMetadata(event: Record<string, unknown>) {
  const metadata = Object.fromEntries(
    telemetryPreviewMetadataKeys
      .filter((key) => event[key] !== undefined)
      .map((key) => [key, event[key]]),
  );

  return Object.keys(metadata).length > 0
    ? (metadata as Prisma.InputJsonValue)
    : undefined;
}

function asMetadataRecord(value: Prisma.InputJsonValue | undefined) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    return value as Record<string, unknown>;
  }

  return {};
}

async function buildMergedMetadataUpdate(
  db: IngestDb,
  inferenceId: string,
  event: Record<string, unknown>,
) {
  const existing = await db.inference.findUnique({
    where: { id: inferenceId },
    select: { metadata: true },
  });
  const existingMetadata = asMetadataRecord(
    existing?.metadata as Prisma.InputJsonValue | undefined,
  );
  const previewMetadata = asMetadataRecord(
    extractTelemetryPreviewMetadata(event),
  );
  const extraMetadata = asMetadataRecord(extractMetadata(event));

  const mergedMetadata = {
    ...existingMetadata,
    ...previewMetadata,
    ...extraMetadata,
  };

  return Object.keys(mergedMetadata).length > 0
    ? (mergedMetadata as Prisma.InputJsonValue)
    : undefined;
}

function isInferenceEventIdConflict(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray(error.meta?.target) &&
    error.meta.target.includes("eventId")
  );
}

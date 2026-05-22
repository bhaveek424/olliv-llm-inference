import { Prisma, type PrismaClient } from "@prisma/client";

import {
  parseInferenceLifecycleEventPayload,
  type InferenceLifecycleEventPayload,
} from "@/lib/inference-lifecycle-event-schema";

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

  const event = parsed.data;
  const occurredAt = new Date(event.occurredAt);

  const existingEvent = await db.inferenceEvent.findUnique({
    where: { eventId: event.eventId },
    select: { id: true },
  });

  if (existingEvent) {
    return { status: "duplicate", eventId: event.eventId };
  }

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
      await upsertStartedInference(db, event, occurredAt);
      break;
    case "inference.first_token":
      await updateFirstTokenInference(db, event, occurredAt);
      break;
    case "inference.completed":
      await updateCompletedInference(db, event, occurredAt);
      break;
  }

  return { status: "created", eventId: event.eventId };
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

  const metadata = extractMetadata(event);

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
  await ensureInferenceExists(db, event, occurredAt);

  await db.inference.update({
    where: { id: event.inferenceId },
    data: {
      firstTokenAt: occurredAt,
      timeToFirstTokenMs: event.timeToFirstTokenMs,
      ...buildMetadataUpdateFields(event),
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
  await ensureInferenceExists(db, event, occurredAt);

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
      ...buildMetadataUpdateFields(event),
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

const knownPayloadKeys = new Set([
  "schemaVersion",
  "eventId",
  "eventType",
  "inferenceId",
  "conversationId",
  "occurredAt",
  "modelGateway",
  "modelPublisher",
  "modelId",
  "assistantMessageId",
  "timeToFirstTokenMs",
  "latencyMs",
  "inputTokens",
  "outputTokens",
  "totalTokens",
]);

function extractMetadata(event: Record<string, unknown>) {
  const metadata = Object.fromEntries(
    Object.entries(event).filter(([key]) => !knownPayloadKeys.has(key)),
  );

  return Object.keys(metadata).length > 0
    ? (metadata as Prisma.InputJsonValue)
    : undefined;
}

function buildMetadataUpdateFields(event: Record<string, unknown>) {
  const metadata = extractMetadata(event);

  return metadata === undefined ? {} : { metadata };
}

function isInferenceEventIdConflict(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray(error.meta?.target) &&
    error.meta.target.includes("eventId")
  );
}

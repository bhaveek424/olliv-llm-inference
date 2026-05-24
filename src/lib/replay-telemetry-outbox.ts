import type { PrismaClient } from "@prisma/client";

import { ingestInferenceLifecycleEvent } from "@/lib/ingest-inference-lifecycle-event";
import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";

type ReplayTelemetryOutboxDb = Pick<PrismaClient, "telemetryOutbox"> &
  Parameters<typeof ingestInferenceLifecycleEvent>[0];

const EVENT_PRIORITY: Record<string, number> = {
  "inference.started": 0,
  "inference.first_token": 1,
  "inference.completed": 2,
  "inference.failed": 2,
  "inference.cancelled": 2,
};

function sortLifecyclePayloads(payloads: InferenceLifecycleEventPayload[]) {
  return [...payloads].sort((left, right) => {
    const leftPriority = EVENT_PRIORITY[left.eventType] ?? 99;
    const rightPriority = EVENT_PRIORITY[right.eventType] ?? 99;

    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }

    return left.occurredAt.localeCompare(right.occurredAt);
  });
}

export type ReplayTelemetryOutboxResult = {
  attempted: number;
  delivered: number;
  failed: number;
};

export async function replayTelemetryOutbox(
  db: ReplayTelemetryOutboxDb,
): Promise<ReplayTelemetryOutboxResult> {
  const pendingEntries = await db.telemetryOutbox.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
  });

  const payloads = sortLifecyclePayloads(
    pendingEntries.map(
      (entry) => entry.payload as InferenceLifecycleEventPayload,
    ),
  );

  let delivered = 0;
  let failed = 0;

  for (const payload of payloads) {
    const entry = pendingEntries.find((row) => row.eventId === payload.eventId);

    if (!entry) {
      continue;
    }

    try {
      await ingestInferenceLifecycleEvent(db, payload);

      await db.telemetryOutbox.update({
        where: { id: entry.id },
        data: {
          status: "delivered",
          deliveredAt: new Date(),
          lastAttemptAt: new Date(),
          lastError: null,
        },
      });

      delivered += 1;
    } catch (error) {
      const lastError =
        error instanceof Error ? error.message : "Telemetry replay failed";

      await db.telemetryOutbox.update({
        where: { id: entry.id },
        data: {
          lastAttemptAt: new Date(),
          lastError,
        },
      });

      failed += 1;
    }
  }

  return {
    attempted: payloads.length,
    delivered,
    failed,
  };
}

import { Prisma, type PrismaClient } from "@prisma/client";

import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";
import { DEFAULT_TELEMETRY_OUTBOX_MAX_ATTEMPTS } from "@/lib/telemetry-delivery";

type TelemetryOutboxDb = Pick<PrismaClient, "telemetryOutbox">;

export async function persistUndeliveredTelemetryEvent(
  db: TelemetryOutboxDb,
  payload: InferenceLifecycleEventPayload,
  metadata: {
    attemptCount: number;
    lastError: string;
  },
) {
  const now = new Date();

  await db.telemetryOutbox.upsert({
    where: { eventId: payload.eventId },
    create: {
      eventId: payload.eventId,
      payload: payload as Prisma.InputJsonValue,
      status: "pending",
      attemptCount: metadata.attemptCount,
      lastAttemptAt: now,
      lastError: metadata.lastError,
    },
    update: {
      payload: payload as Prisma.InputJsonValue,
      status: "pending",
      attemptCount: metadata.attemptCount,
      lastAttemptAt: now,
      lastError: metadata.lastError,
      deliveredAt: null,
      failedAt: null,
    },
  });
}

export async function drainTelemetryOutbox(
  db: TelemetryOutboxDb,
  deps: {
    deliver: (payload: InferenceLifecycleEventPayload) => Promise<void>;
    maxAttempts?: number;
  },
) {
  const maxAttempts =
    deps.maxAttempts ?? DEFAULT_TELEMETRY_OUTBOX_MAX_ATTEMPTS;
  const pendingEntries = await db.telemetryOutbox.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
  });

  for (const entry of pendingEntries) {
    const payload = entry.payload as InferenceLifecycleEventPayload;
    const now = new Date();

    try {
      await deps.deliver(payload);

      await db.telemetryOutbox.update({
        where: { id: entry.id },
        data: {
          status: "delivered",
          deliveredAt: now,
          lastAttemptAt: now,
          lastError: null,
        },
      });
    } catch (error) {
      const attemptCount = entry.attemptCount + 1;
      const lastError =
        error instanceof Error ? error.message : "Telemetry delivery failed";
      const terminal = attemptCount >= maxAttempts;

      await db.telemetryOutbox.update({
        where: { id: entry.id },
        data: {
          attemptCount,
          lastAttemptAt: now,
          lastError,
          ...(terminal
            ? {
                status: "failed",
                failedAt: now,
              }
            : {}),
        },
      });
    }
  }
}

import { describe, expect, it, vi } from "vitest";

import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";
import {
  drainTelemetryOutbox,
  persistUndeliveredTelemetryEvent,
} from "@/lib/telemetry-outbox";

const samplePayload: InferenceLifecycleEventPayload = {
  schemaVersion: 1,
  eventId: "event-started-1",
  eventType: "inference.started",
  inferenceId: "inference-1",
  conversationId: "conversation-1",
  occurredAt: "2026-01-01T00:00:00.000Z",
  modelGateway: "nvidia-nim",
  modelPublisher: "meta",
  modelId: "meta/llama-3.1-8b-instruct",
};

type MockOutboxEntry = {
  id: string;
  eventId: string;
  payload: InferenceLifecycleEventPayload;
  status: "pending" | "delivered" | "failed";
  attemptCount: number;
  lastAttemptAt: Date | null;
  deliveredAt: Date | null;
  failedAt: Date | null;
  lastError: string | null;
};

function createMockOutboxDb(initialEntries: MockOutboxEntry[] = []) {
  const entries = [...initialEntries];

  return {
    entries,
    db: {
      telemetryOutbox: {
        upsert: async ({
          where,
          create,
        }: {
          where: { eventId: string };
          create: Omit<MockOutboxEntry, "id">;
        }) => {
          const existingIndex = entries.findIndex(
            (entry) => entry.eventId === where.eventId,
          );

          if (existingIndex >= 0) {
            return entries[existingIndex];
          }

          const created = {
            id: `outbox-${entries.length + 1}`,
            ...create,
          };
          entries.push(created);
          return created;
        },
        findMany: async ({
          where,
        }: {
          where: { status: "pending" };
        }) =>
          entries.filter((entry) => entry.status === where.status),
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockOutboxEntry>;
        }) => {
          const entry = entries.find((item) => item.id === where.id);

          if (!entry) {
            throw new Error("Outbox entry not found");
          }

          Object.assign(entry, data);
          return entry;
        },
      },
    },
  };
}

describe("persistUndeliveredTelemetryEvent", () => {
  it("stores pending outbox records with retry metadata", async () => {
    const { db, entries } = createMockOutboxDb();

    await persistUndeliveredTelemetryEvent(db, samplePayload, {
      attemptCount: 3,
      lastError: "503 unavailable",
    });

    expect(entries).toEqual([
      expect.objectContaining({
        eventId: "event-started-1",
        payload: samplePayload,
        status: "pending",
        attemptCount: 3,
        lastError: "503 unavailable",
        lastAttemptAt: expect.any(Date),
      }),
    ]);
  });
});

describe("drainTelemetryOutbox", () => {
  it("delivers pending outbox events and marks them delivered", async () => {
    const deliver = vi.fn(async () => {});
    const { db, entries } = createMockOutboxDb([
      {
        id: "outbox-1",
        eventId: "event-started-1",
        payload: samplePayload,
        status: "pending",
        attemptCount: 3,
        lastAttemptAt: new Date("2026-01-01T00:00:00.000Z"),
        deliveredAt: null,
        failedAt: null,
        lastError: "503 unavailable",
      },
    ]);

    await drainTelemetryOutbox(db, {
      deliver,
      maxAttempts: 6,
    });

    expect(deliver).toHaveBeenCalledWith(samplePayload);
    expect(entries[0]).toMatchObject({
      status: "delivered",
      deliveredAt: expect.any(Date),
    });
  });

  it("persists retry attempts and terminal failure state when drain delivery fails", async () => {
    const deliver = vi.fn(async () => {
      throw new Error("ingestion still unavailable");
    });
    const { db, entries } = createMockOutboxDb([
      {
        id: "outbox-1",
        eventId: "event-started-1",
        payload: samplePayload,
        status: "pending",
        attemptCount: 5,
        lastAttemptAt: new Date("2026-01-01T00:00:00.000Z"),
        deliveredAt: null,
        failedAt: null,
        lastError: "503 unavailable",
      },
    ]);

    await drainTelemetryOutbox(db, {
      deliver,
      maxAttempts: 6,
    });

    expect(entries[0]).toMatchObject({
      status: "failed",
      attemptCount: 6,
      lastError: "ingestion still unavailable",
      failedAt: expect.any(Date),
      lastAttemptAt: expect.any(Date),
    });
  });
});

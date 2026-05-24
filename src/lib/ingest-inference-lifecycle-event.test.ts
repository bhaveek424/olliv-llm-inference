import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  ingestInferenceLifecycleEvent,
  InvalidInferenceLifecycleEventError,
} from "./ingest-inference-lifecycle-event";

type MockDb = Parameters<typeof ingestInferenceLifecycleEvent>[0];

function createMockDb(options?: {
  createEventImpl?: (data: Record<string, unknown>) => Promise<{ id: string }>;
}) {
  const rawEvents: Array<Record<string, unknown>> = [];
  const inferences = new Map<string, Record<string, unknown>>();

  const db: MockDb = {
    inferenceEvent: {
      findUnique: async ({ where: { eventId } }) =>
        rawEvents.find((event) => event.eventId === eventId) ?? null,
      create: async ({ data }) => {
        if (options?.createEventImpl) {
          return options.createEventImpl(data);
        }

        rawEvents.push(data);
        return { id: `raw-event-${rawEvents.length}` };
      },
    },
    inference: {
      findUnique: async ({ where: { id } }) => inferences.get(id) ?? null,
      create: async ({ data }) => {
        inferences.set(data.id as string, data);
        return data;
      },
      update: async ({ where: { id }, data }) => {
        const existing = inferences.get(id) ?? {};
        const updated = { ...existing, ...data };
        inferences.set(id, updated);
        return updated;
      },
    },
  };

  return { db, rawEvents, inferences };
}

function createStartedPayload(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    eventId: "event-started-1",
    eventType: "inference.started",
    inferenceId: "inference-1",
    conversationId: "conversation-1",
    occurredAt: "2026-01-01T00:00:00.000Z",
    modelGateway: "nvidia-nim",
    modelPublisher: "meta",
    modelId: "meta/llama-3.1-8b-instruct",
    ...overrides,
  };
}

describe("ingestInferenceLifecycleEvent", () => {
  it("stores a valid inference.started event and creates the normalized Inference row", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    const result = await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload(),
    );

    expect(result).toEqual({ status: "created", eventId: "event-started-1" });
    expect(rawEvents).toHaveLength(1);
    expect(rawEvents[0]).toMatchObject({
      eventId: "event-started-1",
      eventType: "inference.started",
      inferenceId: "inference-1",
      schemaVersion: 1,
    });
    expect(inferences.get("inference-1")).toMatchObject({
      id: "inference-1",
      conversationId: "conversation-1",
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
      status: "in_progress",
      startedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
  });

  it("rejects malformed lifecycle event payloads", async () => {
    const { db } = createMockDb();

    await expect(
      ingestInferenceLifecycleEvent(db, {
        schemaVersion: 1,
        eventType: "inference.started",
      }),
    ).rejects.toBeInstanceOf(InvalidInferenceLifecycleEventError);

    await expect(
      ingestInferenceLifecycleEvent(db, {
        ...createStartedPayload(),
        eventId: "event-first-token-invalid",
        eventType: "inference.first_token",
      }),
    ).rejects.toBeInstanceOf(InvalidInferenceLifecycleEventError);

    await expect(
      ingestInferenceLifecycleEvent(db, {
        ...createStartedPayload(),
        eventId: "event-completed-invalid",
        eventType: "inference.completed",
      }),
    ).rejects.toBeInstanceOf(InvalidInferenceLifecycleEventError);
  });

  it("preserves unknown metadata in the raw payload and normalized Inference row", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        traceParent: "00-abc-def-01",
        customTag: "preview-run",
      }),
    );

    expect(rawEvents[0]?.payload).toMatchObject({
      traceParent: "00-abc-def-01",
      customTag: "preview-run",
    });
    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        traceParent: "00-abc-def-01",
        customTag: "preview-run",
      },
    });
  });

  it("keeps started metadata on the normalized Inference row after later lifecycle events", async () => {
    const { db, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        traceParent: "00-abc-def-01",
      }),
    );
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-first-token-1",
      eventType: "inference.first_token",
      occurredAt: "2026-01-01T00:00:00.500Z",
      timeToFirstTokenMs: 500,
    });
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-completed-1",
      eventType: "inference.completed",
      occurredAt: "2026-01-01T00:00:02.000Z",
      assistantMessageId: "message-assistant-1",
      latencyMs: 2000,
    });

    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        traceParent: "00-abc-def-01",
      },
      status: "completed",
      timeToFirstTokenMs: 500,
    });
  });

  it("updates time to first token for inference.first_token events", async () => {
    const { db, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(db, createStartedPayload());
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-first-token-1",
      eventType: "inference.first_token",
      occurredAt: "2026-01-01T00:00:00.500Z",
      timeToFirstTokenMs: 500,
    });

    expect(inferences.get("inference-1")).toMatchObject({
      firstTokenAt: new Date("2026-01-01T00:00:00.500Z"),
      timeToFirstTokenMs: 500,
    });
  });

  it("marks the Inference completed and records latency and token usage", async () => {
    const { db, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(db, createStartedPayload());
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-completed-1",
      eventType: "inference.completed",
      occurredAt: "2026-01-01T00:00:02.000Z",
      assistantMessageId: "message-assistant-1",
      latencyMs: 2000,
      inputTokens: 12,
      outputTokens: 34,
      totalTokens: 46,
    });

    expect(inferences.get("inference-1")).toMatchObject({
      status: "completed",
      completedAt: new Date("2026-01-01T00:00:02.000Z"),
      assistantMessageId: "message-assistant-1",
      latencyMs: 2000,
      inputTokens: 12,
      outputTokens: 34,
      totalTokens: 46,
    });
  });

  it("treats duplicate event IDs as idempotent without creating another raw event", async () => {
    const { db, rawEvents } = createMockDb();
    const payload = createStartedPayload();

    const first = await ingestInferenceLifecycleEvent(db, payload);
    const second = await ingestInferenceLifecycleEvent(db, payload);

    expect(first).toEqual({ status: "created", eventId: "event-started-1" });
    expect(second).toEqual({ status: "duplicate", eventId: "event-started-1" });
    expect(rawEvents).toHaveLength(1);
  });

  it("returns duplicate when concurrent inserts race on the same event ID", async () => {
    const { db, rawEvents } = createMockDb({
      createEventImpl: async (data) => {
        rawEvents.push(data);
        throw new Prisma.PrismaClientKnownRequestError(
          "Unique constraint failed",
          {
            code: "P2002",
            clientVersion: "test",
            meta: { target: ["eventId"] },
          },
        );
      },
    });

    const result = await ingestInferenceLifecycleEvent(db, createStartedPayload());

    expect(result).toEqual({ status: "duplicate", eventId: "event-started-1" });
  });

  it("reapplies redaction before storing telemetry previews instead of full Message content", async () => {
    const { db, rawEvents, inferences } = createMockDb();
    const fullInput = `Please help ${"x".repeat(400)} alice@example.com`;

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        inputPreview: fullInput,
        inputRedaction: { applied: false, matchedCategories: [] },
      }),
    );

    const storedPayload = rawEvents[0]?.payload as Record<string, unknown>;

    expect(storedPayload.inputPreview).not.toBe(fullInput);
    expect(storedPayload.inputPreview).not.toContain("alice@example.com");
    expect(String(storedPayload.inputPreview).length).toBeLessThanOrEqual(256);
    expect(storedPayload.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        inputPreview: storedPayload.inputPreview,
        inputRedaction: storedPayload.inputRedaction,
      },
    });
  });

  it("preserves redaction metadata when ingestion receives already-redacted previews", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        inputPreview: "Contact [REDACTED] for help.",
        inputRedaction: { applied: true, matchedCategories: ["email"] },
      }),
    );

    const storedPayload = rawEvents[0]?.payload as Record<string, unknown>;

    expect(storedPayload.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        inputPreview: "Contact [REDACTED] for help.",
        inputRedaction: {
          applied: true,
          matchedCategories: ["email"],
        },
      },
    });
  });

  it("keeps input preview metadata when first_token events include extra metadata", async () => {
    const { db, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        inputPreview: "Contact [REDACTED] for help.",
        inputRedaction: { applied: true, matchedCategories: ["email"] },
      }),
    );
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-first-token-1",
      eventType: "inference.first_token",
      occurredAt: "2026-01-01T00:00:00.500Z",
      timeToFirstTokenMs: 500,
      traceParent: "00-abc-def-01",
    });

    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        inputPreview: "Contact [REDACTED] for help.",
        inputRedaction: {
          applied: true,
          matchedCategories: ["email"],
        },
        traceParent: "00-abc-def-01",
      },
    });
  });

  it("sanitizes preview fields even when they arrive on the wrong lifecycle event type", async () => {
    const { db, rawEvents } = createMockDb();

    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-completed-misplaced-input",
      eventType: "inference.completed",
      assistantMessageId: "message-assistant-1",
      latencyMs: 1200,
      inputPreview: "Email alice@example.com",
      inputRedaction: { applied: false, matchedCategories: [] },
    });

    const storedPayload = rawEvents[0]?.payload as Record<string, unknown>;

    expect(storedPayload.inputPreview).not.toContain("alice@example.com");
    expect(storedPayload.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("strips passthrough message-content fields before storing telemetry", async () => {
    const { db, rawEvents, inferences } = createMockDb();
    const fullMessage = `Full prompt ${"x".repeat(400)} alice@example.com`;

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        inputContent: fullMessage,
        prompt: fullMessage,
        messages: [{ role: "user", content: fullMessage }],
        rawOutput: fullMessage,
        traceParent: "00-abc-def-01",
      }),
    );

    const storedPayload = rawEvents[0]?.payload as Record<string, unknown>;

    expect(storedPayload).not.toHaveProperty("inputContent");
    expect(storedPayload).not.toHaveProperty("prompt");
    expect(storedPayload).not.toHaveProperty("messages");
    expect(storedPayload).not.toHaveProperty("rawOutput");
    expect(storedPayload.traceParent).toBe("00-abc-def-01");
    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        traceParent: "00-abc-def-01",
      },
    });
    expect(inferences.get("inference-1")?.metadata).not.toHaveProperty(
      "inputContent",
    );
  });

  it("redacts sensitive values in short passthrough metadata before storing telemetry", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        customerEmail: "alice@example.com",
        apiToken: "sk-live123456789012345678901234567890",
        traceParent: "00-abc-def-01",
      }),
    );

    const storedPayload = rawEvents[0]?.payload as Record<string, unknown>;

    expect(storedPayload.customerEmail).toBe("[REDACTED]");
    expect(storedPayload.apiToken).toBe("[REDACTED]");
    expect(storedPayload.traceParent).toBe("00-abc-def-01");
    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        customerEmail: "[REDACTED]",
        apiToken: "[REDACTED]",
        traceParent: "00-abc-def-01",
      },
    });
  });

  it("stores redacted output previews on completed events and merges input preview metadata", async () => {
    const { db, inferences } = createMockDb();
    const fullOutput = `Token sk-live123456789012345678901234567890 ${"y".repeat(400)}`;

    await ingestInferenceLifecycleEvent(
      db,
      createStartedPayload({
        inputPreview: "Summarize my day",
        inputRedaction: { applied: false, matchedCategories: [] },
      }),
    );
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-completed-1",
      eventType: "inference.completed",
      occurredAt: "2026-01-01T00:00:02.000Z",
      assistantMessageId: "message-assistant-1",
      latencyMs: 2000,
      outputPreview: fullOutput,
      outputRedaction: { applied: false, matchedCategories: [] },
    });

    expect(inferences.get("inference-1")).toMatchObject({
      metadata: {
        inputPreview: "Summarize my day",
        inputRedaction: { applied: false, matchedCategories: [] },
        outputPreview: expect.not.stringContaining("sk-live"),
        outputRedaction: {
          applied: true,
          matchedCategories: ["api_key"],
        },
      },
    });
  });

  it("stores inference.failed events and marks the normalized Inference failed", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(db, createStartedPayload());
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-failed-1",
      eventType: "inference.failed",
      occurredAt: "2026-01-01T00:00:02.000Z",
      errorType: "Error",
      errorPreview: "stream dropped",
      errorRedaction: { applied: false, matchedCategories: [] },
    });

    expect(rawEvents).toHaveLength(2);
    expect(rawEvents[1]).toMatchObject({
      eventId: "event-failed-1",
      eventType: "inference.failed",
    });
    expect(inferences.get("inference-1")).toMatchObject({
      status: "failed",
      completedAt: new Date("2026-01-01T00:00:02.000Z"),
      metadata: {
        errorType: "Error",
        errorPreview: "stream dropped",
        errorRedaction: { applied: false, matchedCategories: [] },
      },
    });
  });

  it("creates the normalized Inference row before storing out-of-order first_token events", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    const result = await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-first-token-early",
      eventType: "inference.first_token",
      occurredAt: "2026-01-01T00:00:00.500Z",
      timeToFirstTokenMs: 500,
    });

    expect(result).toEqual({
      status: "created",
      eventId: "event-first-token-early",
    });
    expect(inferences.has("inference-1")).toBe(true);
    expect(rawEvents).toHaveLength(1);
    expect(inferences.get("inference-1")).toMatchObject({
      status: "in_progress",
      timeToFirstTokenMs: 500,
    });
  });

  it("stores inference.cancelled events and marks the normalized Inference cancelled", async () => {
    const { db, rawEvents, inferences } = createMockDb();

    await ingestInferenceLifecycleEvent(db, createStartedPayload());
    await ingestInferenceLifecycleEvent(db, {
      ...createStartedPayload(),
      eventId: "event-cancelled-1",
      eventType: "inference.cancelled",
      occurredAt: "2026-01-01T00:00:02.000Z",
      latencyMs: 1500,
      assistantMessageId: "message-assistant-partial",
      outputPreview: "Partial response",
      outputRedaction: { applied: false, matchedCategories: [] },
    });

    expect(rawEvents).toHaveLength(2);
    expect(rawEvents[1]).toMatchObject({
      eventId: "event-cancelled-1",
      eventType: "inference.cancelled",
    });
    expect(inferences.get("inference-1")).toMatchObject({
      status: "cancelled",
      completedAt: new Date("2026-01-01T00:00:02.000Z"),
      latencyMs: 1500,
      assistantMessageId: "message-assistant-partial",
      metadata: {
        outputPreview: "Partial response",
        outputRedaction: { applied: false, matchedCategories: [] },
      },
    });
  });
});

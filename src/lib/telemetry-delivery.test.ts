import { describe, expect, it, vi } from "vitest";

import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";
import { createReliableTelemetryDeliverer } from "@/lib/telemetry-delivery";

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

describe("createReliableTelemetryDeliverer", () => {
  it("retries transient delivery failures with backoff before persisting to the outbox", async () => {
    const sleep = vi.fn(async () => {});
    const deliver = vi
      .fn()
      .mockRejectedValueOnce(new Error("503 unavailable"))
      .mockRejectedValueOnce(new Error("503 unavailable"))
      .mockResolvedValue(undefined);
    const persistToOutbox = vi.fn(async () => {});

    const deliverReliably = createReliableTelemetryDeliverer({
      deliver,
      persistToOutbox,
      maxAttempts: 3,
      baseDelayMs: 10,
      sleep,
    });

    await deliverReliably(samplePayload);

    expect(deliver).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenNthCalledWith(1, 10);
    expect(sleep).toHaveBeenNthCalledWith(2, 20);
    expect(persistToOutbox).not.toHaveBeenCalled();
  });

  it("persists undelivered events to the outbox after retries are exhausted", async () => {
    const sleep = vi.fn(async () => {});
    const deliveryError = new Error("503 unavailable");
    const deliver = vi.fn(async () => {
      throw deliveryError;
    });
    const persistToOutbox = vi.fn(async () => {});

    const deliverReliably = createReliableTelemetryDeliverer({
      deliver,
      persistToOutbox,
      maxAttempts: 3,
      baseDelayMs: 5,
      sleep,
    });

    await deliverReliably(samplePayload);

    expect(deliver).toHaveBeenCalledTimes(3);
    expect(persistToOutbox).toHaveBeenCalledWith(samplePayload, {
      attemptCount: 3,
      lastError: "503 unavailable",
    });
  });
});

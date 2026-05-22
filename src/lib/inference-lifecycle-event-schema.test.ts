import { describe, expect, it } from "vitest";

import { parseInferenceLifecycleEventPayload } from "./inference-lifecycle-event-schema";

describe("parseInferenceLifecycleEventPayload", () => {
  const sharedFields = {
    schemaVersion: 1,
    eventId: "event-1",
    inferenceId: "inference-1",
    conversationId: "conversation-1",
    occurredAt: "2026-01-01T00:00:00.000Z",
    modelGateway: "nvidia-nim",
    modelPublisher: "meta",
    modelId: "meta/llama-3.1-8b-instruct",
  };

  it("accepts inference.started without event-specific fields", () => {
    const result = parseInferenceLifecycleEventPayload({
      ...sharedFields,
      eventType: "inference.started",
    });

    expect(result.success).toBe(true);
  });

  it("rejects inference.first_token without timeToFirstTokenMs", () => {
    const result = parseInferenceLifecycleEventPayload({
      ...sharedFields,
      eventType: "inference.first_token",
    });

    expect(result.success).toBe(false);
  });

  it("rejects inference.completed without assistantMessageId and latencyMs", () => {
    const missingAssistantMessageId = parseInferenceLifecycleEventPayload({
      ...sharedFields,
      eventType: "inference.completed",
      latencyMs: 1000,
    });
    const missingLatency = parseInferenceLifecycleEventPayload({
      ...sharedFields,
      eventType: "inference.completed",
      assistantMessageId: "message-assistant-1",
    });

    expect(missingAssistantMessageId.success).toBe(false);
    expect(missingLatency.success).toBe(false);
  });
});

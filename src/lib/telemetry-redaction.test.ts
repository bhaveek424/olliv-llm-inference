import { describe, expect, it } from "vitest";

import {
  buildTelemetryPreview,
  redactSensitiveContent,
  sanitizeInferenceLifecycleEventForStorage,
  sanitizeTelemetryPreview,
  TELEMETRY_PREVIEW_MAX_LENGTH,
} from "./telemetry-redaction";

describe("redactSensitiveContent", () => {
  it("redacts email addresses and records the email category", () => {
    const result = redactSensitiveContent(
      "Contact me at alice@example.com for details.",
    );

    expect(result.redacted).toBe("Contact me at [REDACTED] for details.");
    expect(result.redaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("redacts phone numbers, credit-card-like numbers, SSNs, and API keys", () => {
    const result = redactSensitiveContent(
      [
        "Call (555) 123-4567",
        "card 4111 1111 1111 1111",
        "ssn 123-45-6789",
        "key sk-test123456789012345678901234567890",
      ].join(" | "),
    );

    expect(result.redacted).toContain("[REDACTED]");
    expect(result.redacted).not.toContain("555");
    expect(result.redacted).not.toContain("4111");
    expect(result.redacted).not.toContain("123-45-6789");
    expect(result.redacted).not.toContain("sk-test");
    expect(result.redaction.applied).toBe(true);
    expect(result.redaction.matchedCategories).toEqual(
      expect.arrayContaining(["phone", "credit_card", "ssn", "api_key"]),
    );
  });

  it("reports no redaction when no sensitive patterns match", () => {
    const result = redactSensitiveContent("Summarize the weather in Boston.");

    expect(result.redacted).toBe("Summarize the weather in Boston.");
    expect(result.redaction).toEqual({
      applied: false,
      matchedCategories: [],
    });
  });
});

describe("buildTelemetryPreview", () => {
  it("bounds preview length after redaction", () => {
    const longContent = `${"a".repeat(TELEMETRY_PREVIEW_MAX_LENGTH + 50)} alice@example.com`;

    const preview = buildTelemetryPreview(longContent);

    expect(preview.preview.length).toBeLessThanOrEqual(
      TELEMETRY_PREVIEW_MAX_LENGTH,
    );
    expect(preview.preview).not.toContain("alice@example.com");
    expect(preview.redaction.applied).toBe(true);
  });
});

describe("sanitizeTelemetryPreview", () => {
  it("preserves redaction metadata when the preview was already redacted", () => {
    const result = sanitizeTelemetryPreview("Contact [REDACTED] for help.", {
      applied: true,
      matchedCategories: ["email"],
    });

    expect(result.preview).toBe("Contact [REDACTED] for help.");
    expect(result.redaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("still redacts sensitive content that bypassed the telemetry wrapper", () => {
    const result = sanitizeTelemetryPreview("Contact alice@example.com for help.", {
      applied: false,
      matchedCategories: [],
    });

    expect(result.preview).toBe("Contact [REDACTED] for help.");
    expect(result.redaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });
});

describe("sanitizeInferenceLifecycleEventForStorage", () => {
  const sharedFields = {
    schemaVersion: 1 as const,
    eventId: "event-1",
    inferenceId: "inference-1",
    conversationId: "conversation-1",
    occurredAt: "2026-01-01T00:00:00.000Z",
    modelGateway: "nvidia-nim",
    modelPublisher: "meta",
    modelId: "meta/llama-3.1-8b-instruct",
  };

  it("reapplies redaction to input previews on inference.started events", () => {
    const fullInput = `Please reset my account for ${"x".repeat(400)} alice@example.com`;

    const sanitized = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.started",
      inputPreview: fullInput,
      inputRedaction: { applied: false, matchedCategories: [] },
    });

    expect(sanitized.eventType).toBe("inference.started");
    if (sanitized.eventType !== "inference.started") {
      throw new Error("Expected inference.started event");
    }

    expect(sanitized.inputPreview).not.toContain("alice@example.com");
    expect(sanitized.inputPreview!.length).toBeLessThanOrEqual(
      TELEMETRY_PREVIEW_MAX_LENGTH,
    );
    expect(sanitized.inputPreview).not.toBe(fullInput);
    expect(sanitized.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("reapplies redaction to output previews on inference.completed events", () => {
    const fullOutput = `Your token is sk-live123456789012345678901234567890 and ${"y".repeat(400)}`;

    const sanitized = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.completed",
      assistantMessageId: "message-assistant-1",
      latencyMs: 1200,
      outputPreview: fullOutput,
      outputRedaction: { applied: false, matchedCategories: [] },
    });

    expect(sanitized.eventType).toBe("inference.completed");
    if (sanitized.eventType !== "inference.completed") {
      throw new Error("Expected inference.completed event");
    }

    expect(sanitized.outputPreview).not.toContain("sk-live");
    expect(sanitized.outputPreview!.length).toBeLessThanOrEqual(
      TELEMETRY_PREVIEW_MAX_LENGTH,
    );
    expect(sanitized.outputPreview).not.toBe(fullOutput);
    expect(sanitized.outputRedaction).toEqual({
      applied: true,
      matchedCategories: ["api_key"],
    });
  });

  it("preserves already-redacted preview metadata on the happy path", () => {
    const sanitized = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.started",
      inputPreview: "Contact [REDACTED] for help.",
      inputRedaction: { applied: true, matchedCategories: ["email"] },
    });

    expect(sanitized.eventType).toBe("inference.started");
    if (sanitized.eventType !== "inference.started") {
      throw new Error("Expected inference.started event");
    }

    expect(sanitized.inputPreview).toBe("Contact [REDACTED] for help.");
    expect(sanitized.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("sanitizes preview fields even when they appear on the wrong lifecycle event type", () => {
    const sanitizedStarted = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.started",
      outputPreview: "Token sk-live123456789012345678901234567890",
      outputRedaction: { applied: false, matchedCategories: [] },
    });
    const sanitizedCompleted = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.completed",
      assistantMessageId: "message-assistant-1",
      latencyMs: 1200,
      inputPreview: "Email alice@example.com",
      inputRedaction: { applied: false, matchedCategories: [] },
    });

    expect(sanitizedStarted.outputPreview).not.toContain("sk-live");
    expect(sanitizedStarted.outputRedaction).toEqual({
      applied: true,
      matchedCategories: ["api_key"],
    });
    expect(sanitizedCompleted.inputPreview).not.toContain("alice@example.com");
    expect(sanitizedCompleted.inputRedaction).toEqual({
      applied: true,
      matchedCategories: ["email"],
    });
  });

  it("strips passthrough message-content fields from lifecycle events", () => {
    const fullMessage = `Full prompt ${"x".repeat(400)} alice@example.com`;

    const sanitized = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.started",
      inputContent: fullMessage,
      prompt: fullMessage,
      messages: [{ role: "user", content: fullMessage }],
      rawOutput: fullMessage,
      traceParent: "00-abc-def-01",
      gatewayMeta: {
        prompt: fullMessage,
        region: "us-east-1",
      },
    });

    expect(sanitized).not.toHaveProperty("inputContent");
    expect(sanitized).not.toHaveProperty("prompt");
    expect(sanitized).not.toHaveProperty("messages");
    expect(sanitized).not.toHaveProperty("rawOutput");
    expect(sanitized).toMatchObject({
      traceParent: "00-abc-def-01",
      gatewayMeta: {
        region: "us-east-1",
      },
    });
    expect(
      (sanitized as Record<string, unknown>).gatewayMeta,
    ).not.toHaveProperty("prompt");
  });

  it("bounds oversized passthrough string metadata", () => {
    const oversizedTag = "tag-".repeat(200);

    const sanitized = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.started",
      customTag: oversizedTag,
    });

    expect(String((sanitized as Record<string, unknown>).customTag).length).toBeLessThanOrEqual(
      TELEMETRY_PREVIEW_MAX_LENGTH,
    );
  });

  it("redacts sensitive values in short passthrough metadata strings", () => {
    const sanitized = sanitizeInferenceLifecycleEventForStorage({
      ...sharedFields,
      eventType: "inference.started",
      customerEmail: "alice@example.com",
      apiToken: "sk-live123456789012345678901234567890",
      traceParent: "00-abc-def-01",
      customTag: "preview-run",
    });

    expect((sanitized as Record<string, unknown>).customerEmail).toBe("[REDACTED]");
    expect((sanitized as Record<string, unknown>).apiToken).toBe("[REDACTED]");
    expect(sanitized).toMatchObject({
      traceParent: "00-abc-def-01",
      customTag: "preview-run",
    });
  });
});

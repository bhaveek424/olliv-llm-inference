import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";

export const TELEMETRY_PREVIEW_MAX_LENGTH = 256;
export const REDACTED_PLACEHOLDER = "[REDACTED]";

export const INFERENCE_LIFECYCLE_KNOWN_PAYLOAD_KEYS = new Set([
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
  "inputPreview",
  "inputRedaction",
  "outputPreview",
  "outputRedaction",
  "errorType",
  "errorPreview",
  "errorRedaction",
]);

const BLOCKED_MESSAGE_CONTENT_FIELD_NAMES = new Set([
  "inputcontent",
  "inputtext",
  "inputmessage",
  "inputprompt",
  "outputcontent",
  "outputtext",
  "outputmessage",
  "outputresponse",
  "rawoutput",
  "rawinput",
  "rawcontent",
  "rawtext",
  "rawmessage",
  "rawprompt",
  "prompt",
  "messages",
  "message",
  "content",
  "text",
  "body",
  "completion",
  "response",
  "transcript",
  "conversation",
  "history",
  "usermessage",
  "assistantmessage",
  "systemmessage",
  "fullinput",
  "fulloutput",
  "fullmessage",
  "fullprompt",
  "fullresponse",
]);

function normalizeFieldName(key: string) {
  return key.replace(/[_-]/g, "").toLowerCase();
}

export function isBlockedMessageContentFieldName(key: string) {
  return BLOCKED_MESSAGE_CONTENT_FIELD_NAMES.has(normalizeFieldName(key));
}

export const REDACTION_CATEGORIES = [
  "email",
  "phone",
  "credit_card",
  "ssn",
  "api_key",
] as const;

export type RedactionCategory = (typeof REDACTION_CATEGORIES)[number];

export type RedactionMetadata = {
  applied: boolean;
  matchedCategories: RedactionCategory[];
};

export type TelemetryPreview = {
  preview: string;
  redaction: RedactionMetadata;
};

type RedactionPattern = {
  category: RedactionCategory;
  pattern: RegExp;
};

const REDACTION_PATTERNS: RedactionPattern[] = [
  {
    category: "email",
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    category: "phone",
    pattern:
      /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)\s*|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b/g,
  },
  {
    category: "credit_card",
    pattern: /\b(?:\d[ -]*?){13,19}\b/g,
  },
  {
    category: "ssn",
    pattern: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    category: "api_key",
    pattern:
      /\b(?:sk|pk|api)[-_][A-Za-z0-9]{16,}\b|\bBearer\s+[A-Za-z0-9\-._~+/]+=*\b|\b(?:api[_-]?key|token|secret)[=:\s]+['"]?[A-Za-z0-9\-._~+/]{16,}\b/gi,
  },
];

function uniqueCategories(categories: RedactionCategory[]) {
  return [...new Set(categories)];
}

export function redactSensitiveContent(content: string): {
  redacted: string;
  redaction: RedactionMetadata;
} {
  let redacted = content;
  const matchedCategories: RedactionCategory[] = [];

  for (const { category, pattern } of REDACTION_PATTERNS) {
    pattern.lastIndex = 0;

    if (pattern.test(redacted)) {
      matchedCategories.push(category);
      pattern.lastIndex = 0;
      redacted = redacted.replace(pattern, REDACTED_PLACEHOLDER);
    }
  }

  return {
    redacted,
    redaction: {
      applied: matchedCategories.length > 0,
      matchedCategories: uniqueCategories(matchedCategories),
    },
  };
}

function boundPreviewLength(content: string, maxLength = TELEMETRY_PREVIEW_MAX_LENGTH) {
  if (content.length <= maxLength) {
    return content;
  }

  return `${content.slice(0, maxLength - 1)}…`;
}

export function buildTelemetryPreview(
  content: string,
  maxLength = TELEMETRY_PREVIEW_MAX_LENGTH,
): TelemetryPreview {
  return sanitizeTelemetryPreview(content, undefined, maxLength);
}

function isRedactionMetadata(value: unknown): value is RedactionMetadata {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record.applied === "boolean" &&
    Array.isArray(record.matchedCategories) &&
    record.matchedCategories.every(
      (category) =>
        typeof category === "string" &&
        REDACTION_CATEGORIES.includes(category as RedactionCategory),
    )
  );
}

export function sanitizeTelemetryPreview(
  preview: string,
  existingRedaction?: RedactionMetadata,
  maxLength = TELEMETRY_PREVIEW_MAX_LENGTH,
): TelemetryPreview {
  const { redacted, redaction } = redactSensitiveContent(preview);
  const boundedPreview = boundPreviewLength(redacted, maxLength);

  if (redaction.applied) {
    return {
      preview: boundedPreview,
      redaction,
    };
  }

  if (existingRedaction?.applied) {
    return {
      preview: boundedPreview,
      redaction: existingRedaction,
    };
  }

  return {
    preview: boundedPreview,
    redaction,
  };
}

function sanitizeUnknownPassthroughValue(value: unknown): unknown {
  if (typeof value === "string") {
    return buildTelemetryPreview(value).preview;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeUnknownPassthroughValue(entry));
  }

  if (value && typeof value === "object") {
    return sanitizePassthroughRecord(value as Record<string, unknown>);
  }

  return value;
}

function sanitizePassthroughRecord(record: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(record).flatMap(([key, value]) => {
      if (isBlockedMessageContentFieldName(key)) {
        return [];
      }

      return [[key, sanitizeUnknownPassthroughValue(value)]];
    }),
  );
}

function sanitizePassthroughFields(event: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(event).flatMap(([key, value]) => {
      if (INFERENCE_LIFECYCLE_KNOWN_PAYLOAD_KEYS.has(key)) {
        return [[key, value]];
      }

      if (isBlockedMessageContentFieldName(key)) {
        return [];
      }

      return [[key, sanitizeUnknownPassthroughValue(value)]];
    }),
  );
}

export function sanitizeInferenceLifecycleEventForStorage(
  event: InferenceLifecycleEventPayload,
): InferenceLifecycleEventPayload {
  const eventRecord = event as Record<string, unknown>;
  let sanitizedEvent: Record<string, unknown> = { ...eventRecord };

  if (typeof eventRecord.inputPreview === "string") {
    const { preview, redaction } = sanitizeTelemetryPreview(
      eventRecord.inputPreview,
      isRedactionMetadata(eventRecord.inputRedaction)
        ? eventRecord.inputRedaction
        : undefined,
    );

    sanitizedEvent = {
      ...sanitizedEvent,
      inputPreview: preview,
      inputRedaction: redaction,
    };
  }

  if (typeof eventRecord.outputPreview === "string") {
    const { preview, redaction } = sanitizeTelemetryPreview(
      eventRecord.outputPreview,
      isRedactionMetadata(eventRecord.outputRedaction)
        ? eventRecord.outputRedaction
        : undefined,
    );

    sanitizedEvent = {
      ...sanitizedEvent,
      outputPreview: preview,
      outputRedaction: redaction,
    };
  }

  if (typeof eventRecord.errorPreview === "string") {
    const { preview, redaction } = sanitizeTelemetryPreview(
      eventRecord.errorPreview,
      isRedactionMetadata(eventRecord.errorRedaction)
        ? eventRecord.errorRedaction
        : undefined,
    );

    sanitizedEvent = {
      ...sanitizedEvent,
      errorPreview: preview,
      errorRedaction: redaction,
    };
  }

  return sanitizePassthroughFields(
    sanitizedEvent,
  ) as InferenceLifecycleEventPayload;
}

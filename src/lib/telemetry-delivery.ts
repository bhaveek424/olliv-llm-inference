import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";

export const DEFAULT_TELEMETRY_DELIVERY_ATTEMPTS = 3;
export const DEFAULT_TELEMETRY_DELIVERY_BASE_DELAY_MS = 100;
export const DEFAULT_TELEMETRY_OUTBOX_MAX_ATTEMPTS = 6;

function defaultSleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Telemetry delivery failed";
}

export async function deliverInferenceTelemetryWithRetry(
  deliver: (payload: InferenceLifecycleEventPayload) => Promise<void>,
  payload: InferenceLifecycleEventPayload,
  options: {
    maxAttempts?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
) {
  const maxAttempts = options.maxAttempts ?? DEFAULT_TELEMETRY_DELIVERY_ATTEMPTS;
  const baseDelayMs =
    options.baseDelayMs ?? DEFAULT_TELEMETRY_DELIVERY_BASE_DELAY_MS;
  const sleep = options.sleep ?? defaultSleep;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await deliver(payload);
      return;
    } catch (error) {
      lastError = error;

      if (attempt < maxAttempts) {
        await sleep(baseDelayMs * 2 ** (attempt - 1));
      }
    }
  }

  throw lastError;
}

export function createReliableTelemetryDeliverer(deps: {
  deliver: (payload: InferenceLifecycleEventPayload) => Promise<void>;
  persistToOutbox: (
    payload: InferenceLifecycleEventPayload,
    metadata: { attemptCount: number; lastError: string },
  ) => Promise<void>;
  maxAttempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}) {
  const maxAttempts = deps.maxAttempts ?? DEFAULT_TELEMETRY_DELIVERY_ATTEMPTS;

  return async (payload: InferenceLifecycleEventPayload) => {
    try {
      await deliverInferenceTelemetryWithRetry(deps.deliver, payload, {
        maxAttempts,
        baseDelayMs: deps.baseDelayMs,
        sleep: deps.sleep,
      });
    } catch (error) {
      await deps.persistToOutbox(payload, {
        attemptCount: maxAttempts,
        lastError: getErrorMessage(error),
      });
    }
  };
}

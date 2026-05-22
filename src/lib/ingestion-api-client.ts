import { loadEnv } from "@/lib/env";
import type { InferenceLifecycleEventPayload } from "@/lib/inference-lifecycle-event-schema";

export function createIngestionApiClient(config: {
  baseUrl: string;
  apiKey: string;
}) {
  return {
    async deliver(payload: InferenceLifecycleEventPayload) {
      const response = await fetch(
        new URL("/api/ingest/inference-events", config.baseUrl),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `Ingestion API request failed with ${response.status}: ${body}`,
        );
      }
    },
  };
}

export function createDefaultIngestionApiClient(
  source: NodeJS.ProcessEnv = process.env,
) {
  const env = loadEnv(source);
  const baseUrl = source.INGESTION_API_BASE_URL ?? "http://localhost:3000";

  return createIngestionApiClient({
    baseUrl,
    apiKey: env.INGESTION_API_KEY,
  });
}

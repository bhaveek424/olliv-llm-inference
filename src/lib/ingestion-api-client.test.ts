import { describe, expect, it, vi } from "vitest";

import { createIngestionApiClient } from "./ingestion-api-client";

describe("createIngestionApiClient", () => {
  it("posts lifecycle events to the ingestion API with bearer authorization", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = createIngestionApiClient({
      baseUrl: "http://localhost:3000",
      apiKey: "test-ingestion-key",
    });

    await client.deliver({
      schemaVersion: 1,
      eventId: "event-started-1",
      eventType: "inference.started",
      inferenceId: "inference-1",
      conversationId: "conversation-1",
      occurredAt: "2026-01-01T00:00:00.000Z",
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      new URL("/api/ingest/inference-events", "http://localhost:3000"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-ingestion-key",
        },
        body: JSON.stringify({
          schemaVersion: 1,
          eventId: "event-started-1",
          eventType: "inference.started",
          inferenceId: "inference-1",
          conversationId: "conversation-1",
          occurredAt: "2026-01-01T00:00:00.000Z",
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        }),
      },
    );

    vi.unstubAllGlobals();
  });
});

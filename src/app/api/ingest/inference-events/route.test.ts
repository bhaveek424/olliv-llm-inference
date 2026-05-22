import { describe, expect, it } from "vitest";

import {
  InvalidInferenceLifecycleEventError,
} from "@/lib/ingest-inference-lifecycle-event";

import {
  createPostInferenceEventResponse,
  handlePostInferenceEvent,
  parseRequestJsonBody,
} from "./route";

describe("POST /api/ingest/inference-events", () => {
  it("rejects unauthorized ingestion requests before parsing the body", async () => {
    const request = new Request(
      "http://localhost/api/ingest/inference-events",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      },
    );

    const response = await handlePostInferenceEvent(request, {
      isAuthorized: () => false,
      ingestEvent: async () => ({ status: "created", eventId: "unused" }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("accepts authorized ingestion requests", async () => {
    const request = new Request(
      "http://localhost/api/ingest/inference-events",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-key",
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

    let ingestedPayload: unknown;

    const response = await handlePostInferenceEvent(request, {
      isAuthorized: () => true,
      ingestEvent: async (payload) => {
        ingestedPayload = payload;
        return { status: "created", eventId: "event-started-1" };
      },
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      status: "created",
      eventId: "event-started-1",
    });
    expect(ingestedPayload).toMatchObject({
      eventType: "inference.started",
      inferenceId: "inference-1",
    });
  });

  it("returns 400 for malformed lifecycle event payloads", async () => {
    const response = await createPostInferenceEventResponse(
      { eventType: "inference.started" },
      {
        ingestEvent: async () => {
          throw new InvalidInferenceLifecycleEventError(
            "Invalid lifecycle event payload",
          );
        },
      },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid lifecycle event payload",
    });
  });

  it("returns 400 for malformed JSON bodies after authorization", async () => {
    const request = new Request(
      "http://localhost/api/ingest/inference-events",
      {
        method: "POST",
        body: "{",
        headers: { "Content-Type": "application/json" },
      },
    );

    const response = await handlePostInferenceEvent(request, {
      isAuthorized: () => true,
      ingestEvent: async () => ({ status: "created", eventId: "unused" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid JSON body" });
  });

  it("returns 400 when parseRequestJsonBody is called directly with malformed JSON", async () => {
    const request = new Request(
      "http://localhost/api/ingest/inference-events",
      {
        method: "POST",
        body: "{",
        headers: { "Content-Type": "application/json" },
      },
    );

    const result = await parseRequestJsonBody(request);

    expect(result.error?.status).toBe(400);
    expect(await result.error?.json()).toEqual({ error: "Invalid JSON body" });
  });
});

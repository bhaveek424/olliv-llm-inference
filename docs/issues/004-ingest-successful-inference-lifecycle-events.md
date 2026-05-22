# Ingest Successful Inference Lifecycle Events

## What to build

Implement the core telemetry path for successful streaming Inferences. The chat execution path should emit versioned Inference Lifecycle Events for start, first token, and completion. The Ingestion API should authenticate requests, validate payloads, store append-only raw events, and update a normalized Inference row for dashboard-friendly querying.

This slice proves that inference telemetry flows through the explicit wrapper and Ingestion API rather than through incidental logs.

## Acceptance criteria

- [ ] The telemetry wrapper emits `inference.started`, `inference.first_token`, and `inference.completed` lifecycle events for successful streams.
- [ ] The Ingestion API requires the configured bearer key.
- [ ] Lifecycle event payloads are validated with a versioned schema.
- [ ] Malformed required fields are rejected.
- [ ] Unknown extra metadata is preserved in JSON.
- [ ] Raw Inference Lifecycle Events are stored append-only.
- [ ] One normalized Inference row is created or updated per Inference.
- [ ] Normalized rows include status, timestamps, latency, time to first token, token usage when available, Model Gateway, Model Publisher, and model ID.
- [ ] Tests cover authorized and unauthorized ingestion requests.
- [ ] Tests cover raw event storage and normalized Inference upsert behavior.
- [ ] Tests cover idempotent handling of repeated lifecycle events with the same event ID.

## Blocked by

- 003 Stream NVIDIA NIM Inferences

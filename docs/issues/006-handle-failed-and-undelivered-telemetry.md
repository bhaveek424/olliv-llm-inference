# Handle Failed and Undelivered Telemetry

## What to build

Make telemetry reliable without blocking chat. Failed model calls should emit failure lifecycle telemetry, and failed telemetry delivery should retry with backoff before being persisted to a telemetry outbox. A lightweight worker should drain undelivered events later.

This slice completes the failure handling assumptions for both model failures and ingestion delivery failures.

## Acceptance criteria

- [ ] Failed model calls emit an `inference.failed` lifecycle event.
- [ ] Failure telemetry includes error type and a redacted error message preview.
- [ ] Telemetry emission does not block chat response streaming or failure propagation.
- [ ] Transient ingestion delivery failures are retried with backoff.
- [ ] Events that still cannot be delivered are persisted to a telemetry outbox.
- [ ] A worker can drain the telemetry outbox and mark events delivered.
- [ ] Outbox retry attempts and terminal failure state are persisted.
- [ ] Tests cover failed Inference telemetry.
- [ ] Tests cover ingestion delivery failure, outbox persistence, and successful drain.

## Blocked by

- 004 Ingest Successful Inference Lifecycle Events

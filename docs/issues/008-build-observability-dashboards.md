# Build Observability Dashboards

## What to build

Build first-class observability dashboards backed by normalized Inference rows. The dashboards should make latency, throughput, token usage, errors, cancellations, and recent Inference details visible without relying on framework-internal metrics.

This slice turns the telemetry pipeline into a user-visible operator experience.

## Acceptance criteria

- [ ] The dashboard includes an overview of total Inferences, success rate, error rate, cancellation rate, average latency, and p95 latency.
- [ ] The dashboard shows latency trends including total latency and time to first token.
- [ ] The dashboard shows throughput trends including Inferences over time and tokens over time.
- [ ] The dashboard shows recent errors grouped or filterable by error type, Model Gateway, Model Publisher, and model ID.
- [ ] The dashboard includes a recent Inference table with status, Model Gateway, Model Publisher, model ID, latency, token usage, timestamps, and Telemetry Previews.
- [ ] Dashboard APIs or queries read from normalized Inference rows.
- [ ] Empty, loading, and error states are handled.
- [ ] Tests cover dashboard aggregation for success, failure, cancellation, token usage, missing token usage, and multiple model identities.
- [ ] UI smoke coverage verifies the dashboard renders seeded data.

## Blocked by

- 004 Ingest Successful Inference Lifecycle Events
- 005 Redact Telemetry Previews
- 006 Handle Failed and Undelivered Telemetry
- 007 Cancel Streaming Inferences

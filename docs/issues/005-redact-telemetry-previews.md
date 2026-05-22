# Redact Telemetry Previews

## What to build

Add privacy-aware Telemetry Previews to the inference telemetry path. Telemetry should never duplicate full Message content. Instead, the wrapper should send short redacted previews, and the Ingestion API should validate or reapply redaction before storing telemetry.

This slice should store redaction metadata so reviewers can see when redaction was applied and which pattern categories were detected.

## Acceptance criteria

- [ ] Telemetry events contain redacted input and output Telemetry Previews rather than full Message content.
- [ ] Redaction runs before telemetry is sent to the Ingestion API.
- [ ] The Ingestion API validates or reapplies redaction before storing raw events and normalized Inference data.
- [ ] Email addresses, phone numbers, credit-card-like numbers, SSN-like strings, and API-key/token-looking strings are redacted.
- [ ] Redaction metadata records whether redaction was applied and which redaction categories matched.
- [ ] Preview lengths are bounded.
- [ ] Full Message content remains available only in the Conversation store.
- [ ] Tests cover representative redaction patterns and metadata.
- [ ] Tests prove telemetry storage receives previews rather than full Message content.

## Blocked by

- 004 Ingest Successful Inference Lifecycle Events

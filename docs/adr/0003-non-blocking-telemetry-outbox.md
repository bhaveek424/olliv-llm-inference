# Use Non-Blocking Telemetry with an Outbox

Telemetry ingestion must not block chatbot responses. The SDK/wrapper will emit inference lifecycle events asynchronously, retry transient failures with backoff, and persist undelivered events to a `telemetry_outbox` table so a worker can drain them later; this gives the demo event-based failure handling without introducing Kafka or Redis before they are needed.

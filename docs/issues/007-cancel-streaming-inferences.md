# Cancel Streaming Inferences

## What to build

Add first-class cancellation for active streaming Inferences. The UI should let the user cancel the current assistant response, the stream should abort cleanly, a partial assistant Message should be saved only when content already exists, and telemetry should record a Cancelled Inference.

This slice should preserve the Conversation so the user can continue after cancellation.

## Acceptance criteria

- [ ] The UI exposes a cancel response action while an assistant response is streaming.
- [ ] Cancelling aborts the active stream cleanly.
- [ ] A partial assistant Message is saved only if text was streamed before cancellation.
- [ ] The Conversation remains resumable after cancellation.
- [ ] The next user Message can continue the same Conversation.
- [ ] Cancelling emits an `inference.cancelled` lifecycle event.
- [ ] Cancelled Inference telemetry includes cancellation timestamp, latency until cancellation, and available preview/token metadata.
- [ ] Tests cover cancellation before any streamed content.
- [ ] Tests cover cancellation after partial streamed content.
- [ ] Tests cover continued Conversation use after cancellation.

## Blocked by

- 003 Stream NVIDIA NIM Inferences
- 004 Ingest Successful Inference Lifecycle Events

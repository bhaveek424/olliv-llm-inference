# LLM Inference Logging and Ingestion PRD

## Problem Statement

We need a lightweight LLM application that demonstrates practical inference observability end to end. The user should be able to chat with a foundation model, resume prior Conversations, cancel a streaming response, and inspect operational telemetry such as latency, throughput, token usage, and errors.

The project should also prove that inference telemetry is captured through a deliberate wrapper and ingestion boundary rather than as incidental application logs. It should be simple enough to run with Docker Compose, but structured enough to justify how the same design could grow into a production observability pipeline.

## Solution

Build a Next.js TypeScript application with a conventional React chat UI, Vercel AI SDK streaming, NVIDIA NIM as the first Model Gateway, Postgres persistence, Prisma schema management, and a custom inference telemetry pipeline.

The application will store complete Conversation and Message content for the chatbot experience. Each Inference will emit versioned Inference Lifecycle Events through a lightweight SDK/wrapper. The Ingestion API will authenticate, validate, redact, parse, and store those events as both append-only raw telemetry and normalized Inference rows for dashboard queries.

The UI will include:

1. A streaming chatbot.
2. Conversation list and resume behavior.
3. Cancel response behavior for active streams.
4. Observability dashboards for latency, throughput, errors, cancellations, token usage, and recent Inferences.

The primary demo path will be Docker Compose. Hosted deployment and self-hosted Kubernetes are out of scope for the first implementation, but the architecture notes will explain the path to a production deployment.

## User Stories

1. As an evaluator, I want to run the project with one command, so that I can review the demo without manual infrastructure setup.
2. As an evaluator, I want clear setup instructions, so that I can supply the required NVIDIA API key and start the application.
3. As a chatbot user, I want to create a new Conversation, so that I can ask the assistant a fresh question.
4. As a chatbot user, I want to send a Message, so that I can receive an assistant response.
5. As a chatbot user, I want assistant responses to stream, so that the app feels responsive while the model is generating.
6. As a chatbot user, I want the app to preserve my Conversation, so that I can return to it later.
7. As a chatbot user, I want to list prior Conversations, so that I can choose which one to resume.
8. As a chatbot user, I want to resume a Conversation, so that I can continue the same exchange.
9. As a chatbot user, I want the assistant to use recent Conversation context, so that follow-up questions make sense.
10. As a chatbot user, I want long Conversations to remain usable, so that old Messages do not make every Inference slow or expensive.
11. As a chatbot user, I want to cancel a streaming response, so that I can stop an unwanted or mistaken Inference.
12. As a chatbot user, I want a cancelled response to leave the Conversation usable, so that I can send a corrected Message afterward.
13. As a developer, I want all foundation-model calls to go through a Model Gateway abstraction, so that the app can move from NVIDIA NIM to Bedrock or Vertex AI later.
14. As a developer, I want NVIDIA NIM implemented first, so that the demo can use free or low-cost access to multiple models.
15. As a developer, I want to record the Model Gateway, Model Publisher, and model ID separately, so that dashboards do not confuse API routing with model authorship.
16. As a developer, I want each Inference to emit lifecycle telemetry, so that streaming-specific metrics are visible.
17. As a developer, I want to capture when an Inference starts, so that total latency can be calculated.
18. As a developer, I want to capture time to first token, so that streaming responsiveness can be measured.
19. As a developer, I want to capture completion, failure, and cancellation outcomes, so that operational dashboards reflect real user-visible behavior.
20. As a developer, I want token usage captured when the Model Gateway provides it, so that cost and throughput can be estimated.
21. As a developer, I want telemetry emission to be non-blocking, so that chat responses are not delayed by observability failures.
22. As a developer, I want failed telemetry delivery retried, so that transient ingestion failures do not lose events.
23. As a developer, I want undelivered telemetry stored in an outbox, so that a worker can drain it later.
24. As a developer, I want the Ingestion API to require a bearer key, so that arbitrary clients cannot submit telemetry.
25. As a developer, I want the Ingestion API to validate lifecycle event payloads, so that malformed telemetry does not corrupt the database.
26. As a developer, I want the event schema versioned, so that future schema changes can be handled deliberately.
27. As a developer, I want required telemetry fields stored in normalized columns, so that dashboard queries are simple.
28. As a developer, I want unknown extra metadata preserved in JSON, so that future Model Gateway details are not lost.
29. As a developer, I want raw Inference Lifecycle Events stored append-only, so that ingestion behavior can be audited or reprocessed.
30. As a developer, I want one normalized Inference row per model call, so that dashboards can query outcomes efficiently.
31. As a privacy-conscious reviewer, I want telemetry to contain only redacted Telemetry Previews, so that sensitive chat content is not duplicated into observability records.
32. As a privacy-conscious reviewer, I want full Message content stored only for the Conversation experience, so that product data and telemetry data have different privacy boundaries.
33. As a privacy-conscious reviewer, I want redaction metadata stored, so that I can see whether redaction was applied.
34. As an operator, I want an overview dashboard, so that I can quickly assess the system’s current health.
35. As an operator, I want to see success, error, and cancellation rates, so that I can spot reliability problems.
36. As an operator, I want to see average and p95 latency, so that I can understand model responsiveness.
37. As an operator, I want to see time-to-first-token trends, so that I can evaluate streaming performance.
38. As an operator, I want to see throughput over time, so that I can understand traffic volume.
39. As an operator, I want to see token throughput, so that I can estimate usage intensity.
40. As an operator, I want to see recent errors grouped by gateway, model, and error type, so that I can diagnose failures.
41. As an operator, I want to inspect recent Inferences in a table, so that I can correlate a Conversation with its telemetry.
42. As an evaluator, I want seeded demo data, so that dashboards show meaningful information even before I run live chats.
43. As an evaluator, I want architecture notes, so that I can understand ingestion flow, logging strategy, scaling considerations, and failure assumptions.
44. As an evaluator, I want schema design decisions explained, so that I can assess the database tradeoffs.
45. As an evaluator, I want explicit tradeoffs and future improvements, so that I can see the boundary between demo scope and production scope.
46. As a future maintainer, I want ADRs for durable architectural choices, so that I understand why the TypeScript stack, storage model, and outbox were selected.
47. As a future maintainer, I want terms like Conversation, Message, Inference, Inference Event, Model Gateway, and Model Publisher used consistently, so that the code and documentation remain understandable.

## Implementation Decisions

- Use a monorepo-style Next.js TypeScript application with one backend process for chat, ingestion, dashboard APIs, and worker entry points in the first version.
- Use conventional React UI rather than Tambo. The product’s center of gravity is inference logging and ingestion, not AI-generated UI.
- Use Vercel AI SDK for streaming chat behavior and provider-compatible model execution.
- Use NVIDIA NIM as the only implemented Model Gateway in version one.
- Define a narrow Model Gateway interface so Bedrock and Vertex AI implementations can be added later without rewriting chat, telemetry, or dashboard code.
- Use Postgres as the system of record for Conversations, Messages, Inferences, raw Inference Lifecycle Events, and telemetry outbox records.
- Use Prisma for schema definition, migrations, and typed database access.
- Store complete Conversation and Message content for the chatbot experience.
- Send only a token-budgeted recent Inference Context to the Model Gateway. Store full history but do not send the full Conversation to every Inference.
- Default the Inference Context budget to a configurable value, initially around 8,000 input tokens.
- Do not implement summarization in version one. Treat summarization as a future improvement for very long Conversations.
- Model cancellation as a Cancelled Inference rather than a cancelled Conversation.
- Save a partial assistant Message only when streamed content already exists before cancellation.
- Emit multiple Inference Lifecycle Events for each Inference: start, first token, completion, failure, and cancellation.
- Store append-only raw Inference Lifecycle Events separately from normalized Inference rows.
- Normalize each Inference into a single row containing status, timing, token usage, gateway, publisher, model ID, redaction metadata, and error summaries.
- Authenticate ingestion with a simple internal bearer key in version one.
- Validate ingestion payloads with a versioned schema.
- Reject malformed required fields, tolerate unavailable token usage, and preserve extra gateway metadata in JSON.
- Redact Telemetry Previews before sending telemetry to ingestion and validate/redact again at ingestion.
- Apply baseline redaction for email addresses, phone numbers, credit-card-like numbers, SSN-like strings, and API-key/token-looking strings.
- Treat regex redaction as a baseline demo implementation, with production improvements documented for Presidio, DLP systems, or gateway guardrails.
- Keep telemetry emission non-blocking for chat responses.
- Retry transient telemetry delivery failures with backoff.
- Persist undelivered telemetry into a telemetry outbox and drain it with a lightweight worker.
- Build dashboard queries from normalized Inference rows, not from framework-internal metrics.
- Provide an overview dashboard, latency dashboard, throughput dashboard, error dashboard, and recent Inference table.
- Use anonymous browser-scoped identity in version one. Do not build login, OAuth, roles, or tenant administration.
- Use Docker Compose as the primary demo path.
- Include seed data so dashboards can be evaluated without generating large amounts of live traffic.
- Explain the production scaling path in architecture notes: queue-based ingestion, OpenTelemetry alignment, worker scaling, ClickHouse or warehouse storage for high-volume events, scoped service tokens, tenant isolation, and Kubernetes deployment.

Deep modules to build:

- **Model Gateway**: encapsulates provider-specific model invocation behind a stable streaming interface.
- **Inference Telemetry SDK/Wrapper**: captures lifecycle timing, redacts previews, emits events, and handles non-blocking delivery.
- **Redaction Module**: applies preview redaction and returns redaction metadata.
- **Ingestion Processor**: validates lifecycle events, stores raw events, and updates normalized Inference rows.
- **Telemetry Outbox**: persists failed event deliveries and drains them through retry logic.
- **Conversation Context Builder**: selects a token-budgeted Inference Context from persisted Messages.
- **Dashboard Aggregation Module**: produces latency, throughput, error, token, and status summaries from normalized Inference rows.

## Testing Decisions

- Tests should exercise externally visible behavior and durable contracts rather than implementation details.
- Prioritize tests around deep modules with stable interfaces.
- Test the Model Gateway boundary with mocked gateway responses and stream events rather than live NVIDIA calls.
- Test the Conversation Context Builder by verifying that it includes recent Messages, respects the token budget, and always includes the newest user Message.
- Test the Redaction Module with representative sensitive patterns and expected redaction metadata.
- Test the Inference Telemetry SDK/Wrapper by simulating success, streaming first token, failure, cancellation, and ingestion delivery failure.
- Test the Ingestion Processor by sending valid and invalid versioned lifecycle events and asserting raw event storage plus normalized Inference updates.
- Test idempotency behavior for repeated lifecycle events with the same event ID.
- Test the Telemetry Outbox by simulating ingestion failure, persisted retry, and successful drain.
- Test dashboard aggregation with seeded Inference data covering success, failure, cancellation, token usage, missing token usage, and multiple Model Gateways.
- Add API-level tests for ingestion authorization and payload validation.
- Add UI smoke coverage for starting a Conversation, streaming a response, cancelling a response, listing Conversations, resuming a Conversation, and viewing dashboard data.
- There is no current test prior art in the repository because the codebase has not yet been scaffolded.

## Out of Scope

- Full multi-tenant authentication and authorization.
- User account management, OAuth, SSO, or role-based access control.
- Dynamic provider account management.
- A full plugin system for Model Gateways.
- Implementing Bedrock or Vertex AI in version one.
- Summarized long-term memory for Conversations.
- Vector search or RAG.
- Fine-tuning or local model hosting.
- Production-grade PII detection, tokenization, retention workflows, or legal hold workflows.
- Kafka, Redis Streams, or a dedicated external event bus in version one.
- ClickHouse, warehouse storage, or cold-storage retention tiers in version one.
- Live self-hosted Kubernetes deployment.
- Tambo-based generative UI.
- Mastra-based agent workflows.
- Full OpenTelemetry collector integration, though field names and architecture should remain compatible with that direction.

## Further Notes

Existing documentation decisions to preserve:

- The glossary defines Conversation, Message, Inference, Inference Event, Inference Lifecycle Event, Inference Context, Cancelled Inference, Telemetry Preview, Ingestion API, Model Gateway, and Model Publisher.
- ADR 0001 selects Next.js, Vercel AI SDK, Postgres, Prisma, and conventional React UI over FastAPI, Mastra, and Tambo for the first version.
- ADR 0002 selects separate raw Inference Lifecycle Events and normalized Inference rows.
- ADR 0003 selects non-blocking telemetry delivery with an outbox.

The README should include setup instructions, architecture overview, schema design decisions, tradeoffs, future improvements, and screenshots or a hosted/demo artifact. The architecture notes should explicitly cover ingestion flow, logging strategy, scaling considerations, and failure handling assumptions.

# LLM Inference Logging

A lightweight chatbot and inference observability system. The app streams foundation-model responses, persists Conversations and Messages, emits versioned Inference Lifecycle Events through a deliberate telemetry boundary, ingests those events into Postgres, and exposes operator dashboards backed by normalized `Inference` rows.

## Demo Evidence

| Artifact | Status |
| --- | --- |
| Local Docker Compose demo | Ready |
| Seed data for dashboards | Ready — `pnpm prisma:seed` |
| Hosted demo link | **Pending** — not deployed for this submission |
| Screenshots | **Pending** — see [docs/demo/README.md](docs/demo/README.md) for capture steps |

After seeding, open `http://localhost:3000/dashboard` to review overview metrics, latency/throughput trends, recent errors, and recent Inferences without running live chats first.

## Requirements

- Node.js 24
- pnpm 10
- Docker, for the Compose path
- NVIDIA API key, for live streaming Inferences (optional for dashboard review after seeding)

## Local Setup

Install dependencies:

```bash
pnpm install
```

Copy the example environment:

```bash
cp .env.example .env
```

Generate Prisma Client:

```bash
pnpm prisma:generate
```

Apply migrations:

```bash
pnpm prisma:deploy
```

Seed demo data:

```bash
pnpm prisma:seed
```

Run tests:

```bash
pnpm test
```

Build the app:

```bash
pnpm build
```

Run the development server:

```bash
pnpm dev
```

Then open:

- Chat workspace: `http://localhost:3000/`
- Observability dashboard: `http://localhost:3000/dashboard`

## Chat UI

The chat workspace uses a ChatGPT-style layout inspired by the Tambo analytics template while keeping the custom Olliv backend intact. The app does not depend on Tambo runtime packages; it borrows the bounded shell pattern so long Conversations remain usable:

- The app shell is fixed to the viewport height.
- The conversation sidebar and message thread scroll independently.
- User messages align right in compact bubbles, while assistant messages align left for longer prose.
- The composer stays anchored at the bottom of the chat panel.
- `Enter` sends a Message and `Shift+Enter` inserts a newline.
- The send action becomes a stop action while an assistant response is streaming.
- New Messages auto-scroll into view during streaming.

## Docker Compose

The Compose setup starts the Next.js app and Postgres:

```bash
docker compose up --build
```

The app runs on `http://localhost:3000`, and Postgres is exposed on `localhost:5432`.

After the containers are healthy, apply migrations and seed from your host machine:

```bash
pnpm prisma:deploy
pnpm prisma:seed
```

Or run them inside the app container if you prefer:

```bash
docker compose exec app pnpm prisma:deploy
docker compose exec app pnpm prisma:seed
```

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string used by Prisma |
| `INGESTION_API_KEY` | Bearer key for `POST /api/ingest/inference-events` |
| `NVIDIA_API_KEY` | NVIDIA NIM API key for live streaming Inferences |
| `NVIDIA_NIM_BASE_URL` | OpenAI-compatible NVIDIA NIM base URL. Defaults to `https://integrate.api.nvidia.com/v1` |
| `NVIDIA_MODEL_ID` | Model ID passed to NVIDIA NIM. Defaults to `meta/llama-3.1-8b-instruct` |
| `INFERENCE_CONTEXT_MAX_CHARACTERS` | Character budget for the Inference Context Builder. Defaults to `8000` |

### NVIDIA API Key Configuration

1. Create or copy an API key from [NVIDIA NIM](https://build.nvidia.com/).
2. Set `NVIDIA_API_KEY` in `.env`.
3. Restart the app.

Live chat requires a valid key. Dashboard review works without one after running `pnpm prisma:seed`.

## Seed Data

`pnpm prisma:seed` creates compact, realistic demo records:

- 1 demo `Visitor`
- 3 `Conversation`s with titles and timestamps spread across an hour
- 7 `Message`s, including a partial assistant Message from a cancelled stream
- 4 normalized `Inference`s:
  - 2 completed (NVIDIA NIM and OpenAI identities, with token usage)
  - 1 failed (`RateLimitError`, missing output token totals)
  - 1 cancelled (partial output preview, missing token usage)
- 12 append-only `InferenceEvent`s matching the lifecycle paths above
- Redacted-safe `Telemetry Previews` in inference metadata — truncated previews only, not full Message content

Re-running the seed is idempotent for demo IDs: existing demo rows are removed and recreated.

## Architecture Overview

```text
Browser (React UI)
  ├─ POST /api/conversations/*/messages  → SSE chat stream
  ├─ GET  /api/dashboard/metrics           → dashboard aggregation
  └─ localStorage visitor ID header

Chat API
  ├─ Conversation Context Builder
  ├─ ModelGateway (NVIDIA NIM first)
  ├─ Inference row create/update
  └─ Inference Telemetry wrapper
        └─ async POST /api/ingest/inference-events

Ingestion API
  ├─ bearer auth
  ├─ schema validation (Zod, versioned)
  ├─ preview redaction
  ├─ append-only InferenceEvent storage
  └─ normalized Inference upsert

Postgres via Prisma
  ├─ conversations, messages
  ├─ inferences (query-optimized telemetry)
  ├─ inference_events (append-only audit/replay)
  └─ telemetry_outbox (retry / drain)
```

### Ingestion Flow

1. Each model call creates one normalized `Inference` row in `in_progress`.
2. The telemetry wrapper emits lifecycle events: `inference.started`, `inference.first_token`, then one terminal event (`completed`, `failed`, or `cancelled`).
3. Emission is non-blocking for chat. Transient delivery failures retry with backoff; undelivered payloads land in `telemetry_outbox`.
4. The ingestion API validates the versioned payload, re-applies redaction, stores the raw event append-only, and updates the normalized `Inference` row.
5. Dashboard queries read normalized `Inference` rows only.

## Schema Design

| Table | Role |
| --- | --- |
| `visitors` | Anonymous browser-scoped identity |
| `conversations` | Chat threads |
| `messages` | Full Conversation content for the product experience |
| `inferences` | One normalized row per model call for dashboards |
| `inference_events` | Append-only raw lifecycle telemetry |
| `telemetry_outbox` | Failed deliveries awaiting retry/drain |

### Why store both raw events and normalized Inferences?

Raw `InferenceEvent` rows preserve exactly what the telemetry wrapper emitted. That supports audit, replay, and reprocessing if ingestion rules change. Normalized `Inference` rows keep dashboard queries simple: latency, throughput, token usage, status, and model identity live in typed columns instead of event reconstruction.

This split follows [ADR 0002](docs/adr/0002-store-raw-inference-events-and-normalized-inferences.md).

## Logging, Redaction, and Failure Handling

### Logging strategy

- **Product data**: full `Message` content stays in `messages`.
- **Telemetry data**: only redacted, truncated `Telemetry Previews` and structured metadata cross the ingestion boundary.
- **Operational queries**: dashboards aggregate normalized `Inference` rows, not framework-internal metrics.

### Redaction boundary

Preview fields are redacted in the telemetry wrapper before emission and validated/redacted again at ingestion. Baseline patterns cover email, phone, credit-card-like numbers, SSN-like strings, and API-key-like strings. Full chat content field names are stripped from telemetry payloads.

### Failure handling assumptions

- Chat responses must not block on telemetry delivery ([ADR 0003](docs/adr/0003-non-blocking-telemetry-outbox.md)).
- Ingestion is authenticated with a shared bearer key in this demo.
- Duplicate lifecycle events with the same `eventId` are idempotent.
- Token usage is optional when the Model Gateway does not provide it.
- A lightweight outbox plus retry/drain worker covers transient ingestion failures without introducing Kafka or Redis in v1.

### Scaling considerations

Current design fits a single-region demo and moderate traffic:

- Postgres handles chat persistence and dashboard aggregation.
- Raw event volume will eventually outgrow row-by-row dashboard reconstruction, which is why normalized `Inference` rows exist.
- The ingestion API is synchronous HTTP today; high-volume production would move to queue-based ingestion with horizontally scaled workers.

## Technology Choices

| Choice | Why |
| --- | --- |
| **Next.js** | One TypeScript codebase for UI, streaming chat API, ingestion API, dashboard API, and worker entry points |
| **Vercel AI SDK** | Evaluated in the PRD as a provider abstraction; deferred in implementation in favor of a narrow `ModelGateway` interface plus SSE so the telemetry boundary stays explicit ([ADR 0001](docs/adr/0001-nextjs-ai-sdk-for-chat-and-ingestion.md)). A future provider adapter could wrap AI SDK streaming behind the same gateway contract |
| **NVIDIA NIM** | Free/low-cost access to multiple models through an OpenAI-compatible streaming API for the first gateway implementation |
| **Postgres** | Strong fit for relational chat data, transactional ingestion, and demo-scale dashboard aggregation |
| **Prisma** | Typed schema, migrations, and query access with low ceremony |
| **Conventional React UI** | Plain CSS and fetch/SSE keep the focus on inference logging rather than generated UI frameworks |

## Tradeoffs and Future Improvements

What the demo optimizes for:

- Clear telemetry boundary over framework magic
- Understandable schema over premature warehouse complexity
- Fast evaluator setup over production hardening

What would improve with more time:

- Provider adapters for Bedrock and Vertex AI behind `ModelGateway`
- OpenTelemetry collector integration and semantic convention alignment
- Queue-based ingestion (SQS, Pub/Sub, or NATS) with idempotent consumers
- ClickHouse or warehouse storage for high-volume raw events and long retention
- Auth, scoped service tokens, and tenant isolation
- Kubernetes deployment with separate chat, ingestion, and worker services
- Stronger PII handling (Presidio/DLP), retention policies, and legal hold workflows
- Conversation summarization for very long threads

## Deferred Production Paths

These are intentionally out of scope for the demo but documented so reviewers can see the scaling path:

- **Bedrock / Vertex AI**: add new `ModelGateway` implementations without rewriting chat or telemetry code
- **OpenTelemetry collector**: map lifecycle fields to OTel spans/events and export through a collector
- **Queue-based ingestion**: decouple chat from ingestion throughput limits
- **ClickHouse-style event storage**: keep Postgres for product data, move append-only telemetry to columnar storage
- **Auth and tenant isolation**: replace anonymous visitor IDs with authenticated principals and row-level scoping
- **Kubernetes**: deploy app, ingestion workers, and Postgres/warehouse dependencies as separate services

## Implemented Slices

- Runnable application shell with health checks, Prisma, Postgres, and Docker Compose
- Conversation create/list/resume with browser-scoped visitor identity
- Streaming NVIDIA NIM Inferences through a `ModelGateway` boundary and SSE chat API
- Inference lifecycle telemetry, redaction, ingestion, and outbox retry/drain
- Streaming cancellation with partial assistant Message persistence
- Observability dashboard backed by normalized `Inference` rows
- Demo seed data and evaluator documentation

## Verification

Run these before review:

```bash
pnpm prisma:generate
pnpm test
pnpm build
```

If Postgres is available locally:

```bash
pnpm prisma:deploy
pnpm prisma:seed
```

All commands above pass in the current repository state.

## Further Reading

- [Product requirements](docs/prd/llm-inference-logging-and-ingestion.md)
- [Architecture decision records](docs/adr/)
- [Demo evidence capture steps](docs/demo/README.md)

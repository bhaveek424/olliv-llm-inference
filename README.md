# LLM Inference Logging

A lightweight chatbot and inference observability system. This repository is being built as tracer bullets; the current implementation is the runnable application shell for the later chat, ingestion, telemetry, and dashboard slices.

## Current Status

Implemented slices:

- Runnable application shell with health checks, Prisma, Postgres, and Docker Compose
- Conversation create/list/resume with browser-scoped visitor identity via localStorage and `X-Olliv-Visitor-Id`
- Streaming NVIDIA NIM Inferences through a Model Gateway boundary, Inference Context Builder, and SSE chat API

## Requirements

- Node.js 24
- pnpm 10
- Docker, for the Compose path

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

Run tests:

```bash
pnpm test
```

Run the development server:

```bash
pnpm dev
```

Then open `http://localhost:3000`.

## Docker Compose

The Compose setup starts the Next.js app and Postgres:

```bash
docker compose up --build
```

The app runs on `http://localhost:3000`, and Postgres is exposed on `localhost:5432`.

## Environment Variables

- `DATABASE_URL`: Postgres connection string used by Prisma.
- `INGESTION_API_KEY`: Internal bearer key for the future Ingestion API.
- `NVIDIA_API_KEY`: NVIDIA NIM API key for streaming Inferences.
- `NVIDIA_NIM_BASE_URL`: OpenAI-compatible NVIDIA NIM base URL. Defaults to `https://integrate.api.nvidia.com/v1`.
- `NVIDIA_MODEL_ID`: Model ID passed to NVIDIA NIM. Defaults to `meta/llama-3.1-8b-instruct`.
- `INFERENCE_CONTEXT_MAX_CHARACTERS`: Character budget for the Inference Context Builder. Defaults to `8000`.

## Verification

Current verification commands:

```bash
pnpm test
pnpm build
```

Both should pass before moving to telemetry ingestion.

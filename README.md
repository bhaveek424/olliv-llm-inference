# LLM Inference Logging

A lightweight chatbot and inference observability system. This repository is being built as tracer bullets; the current implementation is the runnable application shell for the later chat, ingestion, telemetry, and dashboard slices.

## Current Status

Implemented in the bootstrap slice:

- Next.js application shell
- Health endpoint at `/api/health`
- Prisma and Postgres configuration
- Docker Compose configuration
- Environment validation boundary
- Vitest test harness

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
- `NVIDIA_API_KEY`: NVIDIA NIM API key for the future Model Gateway.

## Verification

Current verification commands:

```bash
pnpm test
pnpm build
```

Both should pass before moving to the Conversation slice.

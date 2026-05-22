# Use Next.js and Vercel AI SDK for Chat and Ingestion

We will build the chatbot, streaming response path, lightweight inference wrapper, ingestion API, and dashboards in a Next.js TypeScript application using Vercel AI SDK, Postgres, Prisma, and conventional React UI. This keeps the demo focused on the custom inference logging and ingestion pipeline while still supporting multi-provider streaming; Python/FastAPI is deferred to future ML-heavy workers, and Mastra/Tambo are deferred because their agent/UI runtimes would obscure the telemetry boundary this assignment is meant to demonstrate.

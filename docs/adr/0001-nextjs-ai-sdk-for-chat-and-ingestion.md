# Use Next.js and a thin Model Gateway for Chat and Ingestion

We will build the chatbot, streaming response path, lightweight inference wrapper, ingestion API, and dashboards in a Next.js TypeScript application using Postgres, Prisma, and conventional React UI.

Streaming Inferences use a narrow `ModelGateway` interface rather than a full agent runtime. NVIDIA NIM is the first implementation and calls an OpenAI-compatible streaming chat completions API directly. This keeps the custom inference logging and ingestion boundary visible while still making future Bedrock or Vertex gateways straightforward to add behind the same interface.

Python/FastAPI is deferred to future ML-heavy workers. Mastra and Tambo are deferred because their agent/UI runtimes would obscure the telemetry boundary this assignment is meant to demonstrate.

## Consequences

- Chat streaming is implemented with server-sent events and a provider-specific gateway adapter instead of Vercel AI SDK helpers.
- UI code consumes the app's SSE protocol rather than AI SDK React hooks.
- Future provider swaps should add a new `ModelGateway` implementation, not rewrite the chat route or telemetry wrapper.

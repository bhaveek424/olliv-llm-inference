# Seed Demo Data and Finish Documentation

## What to build

Prepare the project for evaluator review. Add realistic seed data, finish README setup instructions, document the architecture and schema decisions, explain tradeoffs and production scaling considerations, and include demo evidence such as screenshots or a hosted/demo artifact if available.

This slice should make the repository understandable and reviewable without requiring the evaluator to infer architecture from code.

## Acceptance criteria

- [ ] Seed data creates Conversations, Messages, successful Inferences, failed Inferences, Cancelled Inferences, token usage, and Telemetry Previews.
- [ ] README explains local setup, Docker Compose usage, required environment variables, and NVIDIA API key configuration.
- [ ] README includes architecture overview and ingestion flow.
- [ ] README explains schema design decisions and why raw lifecycle events and normalized Inferences are both stored.
- [ ] README explains logging strategy, redaction boundary, failure handling assumptions, and scaling considerations.
- [ ] README documents tradeoffs made and what would improve with more time.
- [ ] README explains why Next.js, Vercel AI SDK, NVIDIA NIM, Postgres, Prisma, and conventional React UI were chosen.
- [ ] README explains deferred production paths for Bedrock, Vertex AI, OpenTelemetry collector integration, queue-based ingestion, ClickHouse-style event storage, auth, tenant isolation, and Kubernetes.
- [ ] Demo screenshots, a hosted link, or a video walkthrough is included or explicitly marked as pending.
- [ ] Final verification commands are documented and pass locally.

## Blocked by

- 008 Build Observability Dashboards

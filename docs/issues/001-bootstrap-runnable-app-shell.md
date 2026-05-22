# Bootstrap Runnable App Shell

## What to build

Create the runnable foundation for the LLM Inference Logging application. The project should start locally with Docker Compose, expose a basic Next.js UI, connect to Postgres through Prisma, validate required environment variables, and provide a test harness for the implementation slices that follow.

This slice should not implement chat, inference, or telemetry behavior yet. It should make the repository easy to run and establish the project conventions used by later slices.

## Acceptance criteria

- [ ] `docker compose up` starts the application and Postgres database.
- [ ] The application exposes a basic health or landing page that confirms the app is running.
- [ ] Prisma is configured with an initial migration path and can connect to Postgres.
- [ ] Environment variables are documented and validated at startup or application boundary.
- [ ] The test runner is configured and at least one smoke test proves the harness works.
- [ ] README setup instructions explain how to run the empty shell locally.

## Blocked by

None - can start immediately

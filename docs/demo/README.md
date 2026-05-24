# Demo Evidence

Demo artifacts for evaluator review.

## Status

| Artifact | Status |
| --- | --- |
| Local Docker Compose demo | Ready — see README setup and seed instructions |
| Hosted demo link | **Pending** — not deployed for this submission |
| Dashboard screenshot | **Pending** — capture after running `pnpm prisma:seed` and opening `/dashboard` |
| Chat screenshot | **Pending** — capture after starting a Conversation at `/` |

## Recommended capture flow

1. Start Postgres and the app with Docker Compose or local `pnpm dev`.
2. Run migrations and seed:

```bash
pnpm prisma:deploy
pnpm prisma:seed
```

3. Open `http://localhost:3000/dashboard` and capture the overview metrics, latency/throughput tables, recent errors, and recent inference rows.
4. Open `http://localhost:3000/` and capture the chat workspace with a resumed Conversation.

Place captured images in this directory as:

- `dashboard-overview.png`
- `chat-workspace.png`

Then update the README demo section to reference them.

import { PrismaClient } from "@prisma/client";
import { loadEnvFile } from "node:process";

import { replayTelemetryOutbox } from "../src/lib/replay-telemetry-outbox";

loadEnvFile(".env");

const db = new PrismaClient();

async function main() {
  const result = await replayTelemetryOutbox(db);

  console.log("Telemetry outbox replay complete:");
  console.log(`  attempted: ${result.attempted}`);
  console.log(`  delivered: ${result.delivered}`);
  console.log(`  failed: ${result.failed}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });

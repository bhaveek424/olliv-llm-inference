import { PrismaClient } from "@prisma/client";
import { loadEnvFile } from "node:process";

import { seedDemoData } from "../src/lib/seed-demo-data";

loadEnvFile(".env");

const db = new PrismaClient();

async function main() {
  const result = await seedDemoData(db);

  console.log("Demo seed complete:");
  console.log(`  visitor: ${result.visitorId}`);
  console.log(`  conversations: ${result.conversationCount}`);
  console.log(`  messages: ${result.messageCount}`);
  console.log(`  inferences: ${result.inferenceCount}`);
  console.log(
    `    completed: ${result.completedCount}, failed: ${result.failedCount}, cancelled: ${result.cancelledCount}`,
  );
  console.log(`  inference events: ${result.inferenceEventCount}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });

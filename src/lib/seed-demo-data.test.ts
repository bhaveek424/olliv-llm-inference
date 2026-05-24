import { describe, expect, it } from "vitest";

import {
  DEMO_SEED_IDS,
  getDemoSeedSpecification,
  seedDemoData,
  type SeedDemoDataDb,
} from "./seed-demo-data";

function createMockSeedDb() {
  const records = {
    visitors: [] as Array<Record<string, unknown>>,
    conversations: [] as Array<Record<string, unknown>>,
    messages: [] as Array<Record<string, unknown>>,
    inferences: [] as Array<Record<string, unknown>>,
    inferenceEvents: [] as Array<Record<string, unknown>>,
    deleted: [] as string[],
  };

  const db: SeedDemoDataDb = {
    inferenceEvent: {
      deleteMany: async ({ where }) => {
        records.deleted.push(`inferenceEvent:${JSON.stringify(where)}`);
        return { count: 0 };
      },
    },
    inference: {
      deleteMany: async ({ where }) => {
        records.deleted.push(`inference:${JSON.stringify(where)}`);
        return { count: 0 };
      },
    },
    message: {
      deleteMany: async ({ where }) => {
        records.deleted.push(`message:${JSON.stringify(where)}`);
        return { count: 0 };
      },
    },
    conversation: {
      deleteMany: async ({ where }) => {
        records.deleted.push(`conversation:${JSON.stringify(where)}`);
        return { count: 0 };
      },
    },
    visitor: {
      deleteMany: async ({ where }) => {
        records.deleted.push(`visitor:${JSON.stringify(where)}`);
        return { count: 0 };
      },
      create: async ({ data }) => {
        records.visitors.push(data);
        return data;
      },
    },
    $transaction: async (operations) => {
      if (typeof operations === "function") {
        return operations(db);
      }

      return Promise.all(operations);
    },
  };

  const transactionalDb: SeedDemoDataDb = {
    ...db,
    conversation: {
      ...db.conversation,
      create: async ({ data }) => {
        records.conversations.push(data);
        return data;
      },
    },
    message: {
      ...db.message,
      create: async ({ data }) => {
        records.messages.push(data);
        return data;
      },
    },
    inference: {
      ...db.inference,
      create: async ({ data }) => {
        records.inferences.push(data);
        return data;
      },
    },
    inferenceEvent: {
      ...db.inferenceEvent,
      create: async ({ data }) => {
        records.inferenceEvents.push(data);
        return data;
      },
    },
  };

  return {
    records,
    seedDb: {
      ...db,
      $transaction: async (operations) => {
        if (typeof operations === "function") {
          return operations(transactionalDb);
        }

        return Promise.all(operations);
      },
    } satisfies SeedDemoDataDb,
  };
}

describe("getDemoSeedSpecification", () => {
  it("covers conversations, messages, success, failure, cancellation, tokens, and previews", () => {
    const spec = getDemoSeedSpecification();

    expect(spec.conversations.length).toBeGreaterThanOrEqual(3);
    expect(spec.messages.length).toBeGreaterThanOrEqual(5);
    expect(spec.inferences.some((row) => row.status === "completed")).toBe(true);
    expect(spec.inferences.some((row) => row.status === "failed")).toBe(true);
    expect(spec.inferences.some((row) => row.status === "cancelled")).toBe(true);
    expect(
      spec.inferences.some(
        (row) => row.inputTokens !== null || row.totalTokens !== null,
      ),
    ).toBe(true);
    expect(spec.inferences.some((row) => row.totalTokens === null)).toBe(true);
    expect(
      spec.inferences.every((row) => {
        const metadata = row.metadata as Record<string, unknown>;
        const preview = [
          metadata.inputPreview,
          metadata.outputPreview,
          metadata.errorPreview,
        ]
          .filter((value) => typeof value === "string")
          .join(" ");

        return !preview.includes("alice@example.com");
      }),
    ).toBe(true);
    expect(spec.inferenceEvents.length).toBeGreaterThan(0);
  });
});

describe("seedDemoData", () => {
  it("creates demo records with expected status mix", async () => {
    const { records, seedDb } = createMockSeedDb();

    const result = await seedDemoData(seedDb);

    expect(result).toEqual({
      visitorId: DEMO_SEED_IDS.visitorId,
      conversationCount: 3,
      messageCount: 7,
      inferenceCount: 4,
      completedCount: 2,
      failedCount: 1,
      cancelledCount: 1,
      inferenceEventCount: 12,
    });
    expect(records.visitors).toHaveLength(1);
    expect(records.conversations).toHaveLength(3);
    expect(records.messages).toHaveLength(7);
    expect(records.inferences).toHaveLength(4);
    expect(records.inferenceEvents).toHaveLength(12);
  });
});

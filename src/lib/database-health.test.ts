import { describe, expect, it } from "vitest";

import { checkDatabaseHealth } from "./database-health";

describe("database health", () => {
  it("reports down when the database probe fails", async () => {
    const healthy = await checkDatabaseHealth({
      $queryRaw: async () => {
        throw new Error("connection refused");
      },
    });

    expect(healthy).toBe(false);
  });
});

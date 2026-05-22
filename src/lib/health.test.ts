import { describe, expect, it } from "vitest";

import { checkApplicationHealth } from "./health";

describe("application health", () => {
  it("reports ok when the database is reachable", async () => {
    const health = await checkApplicationHealth({
      database: async () => true,
    });

    expect(health).toEqual({
      ok: true,
      services: {
        database: "ok",
      },
    });
  });
});

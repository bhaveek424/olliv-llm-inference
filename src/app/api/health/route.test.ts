import { describe, expect, it } from "vitest";

import { createHealthResponse } from "./route";

describe("GET /api/health", () => {
  it("returns ok when the application is healthy", async () => {
    const response = await createHealthResponse({
      database: async () => true,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      services: {
        database: "ok",
      },
    });
  });
});

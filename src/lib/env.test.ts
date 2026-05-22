import { describe, expect, it } from "vitest";

import { loadEnv } from "./env";

describe("environment validation", () => {
  it("reports missing required configuration", () => {
    expect(() => loadEnv({})).toThrow(
      "Missing or invalid environment variables: DATABASE_URL, INGESTION_API_KEY",
    );
  });
});

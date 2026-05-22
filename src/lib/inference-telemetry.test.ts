import { describe, expect, it, vi } from "vitest";

import { dispatchInferenceTelemetry } from "./inference-telemetry";

describe("dispatchInferenceTelemetry", () => {
  it("handles rejected telemetry promises without rethrowing", async () => {
    const onError = vi.fn();

    dispatchInferenceTelemetry(
      Promise.reject(new Error("ingestion unavailable")),
      onError,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "ingestion unavailable" }),
    );
  });
});

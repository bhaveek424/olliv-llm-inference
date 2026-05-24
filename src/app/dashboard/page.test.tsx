// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DashboardPage from "./page";

const seededMetrics = {
  overview: {
    totalInferences: 3,
    successRate: 0.667,
    errorRate: 0.333,
    cancellationRate: 0,
    averageLatencyMs: 1750,
    p95LatencyMs: 2000,
  },
  latencyTrend: [
    {
      bucketStart: "2026-01-01T10:00:00.000Z",
      averageLatencyMs: 1750,
      averageTimeToFirstTokenMs: 625,
      inferenceCount: 3,
    },
  ],
  throughputTrend: [
    {
      bucketStart: "2026-01-01T10:00:00.000Z",
      inferenceCount: 3,
      totalTokens: 120,
    },
  ],
  recentErrors: [
    {
      errorType: "TimeoutError",
      count: 1,
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
      lastOccurredAt: "2026-01-01T12:00:01.000Z",
      errorPreview: "upstream timeout",
    },
  ],
  recentInferences: [
    {
      id: "inf-failed",
      status: "failed",
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
      latencyMs: 1500,
      timeToFirstTokenMs: 500,
      inputTokens: 10,
      outputTokens: null,
      totalTokens: null,
      createdAt: "2026-01-01T12:00:00.000Z",
      completedAt: "2026-01-01T12:00:01.000Z",
      telemetryPreview: "upstream timeout",
    },
    {
      id: "inf-completed",
      status: "completed",
      modelGateway: "openai",
      modelPublisher: "openai",
      modelId: "gpt-4o-mini",
      latencyMs: 2000,
      timeToFirstTokenMs: 750,
      inputTokens: 20,
      outputTokens: 40,
      totalTokens: 60,
      createdAt: "2026-01-01T11:00:00.000Z",
      completedAt: "2026-01-01T11:00:02.000Z",
      telemetryPreview: "Completed response",
    },
  ],
};

describe("dashboard page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders seeded dashboard metrics", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => seededMetrics,
      }),
    );

    render(<DashboardPage />);

    expect(
      screen.getByRole("heading", { name: "LLM Inference Logging" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Total Inferences")).toBeInTheDocument();
    });

    expect(
      screen.getByRole("heading", { name: "Total Inferences" }).nextElementSibling,
    ).toHaveTextContent("3");
    expect(screen.getByText("67%")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent Errors" })).toBeInTheDocument();
    expect(screen.getAllByText("TimeoutError").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Recent Inferences" })).toBeInTheDocument();
    expect(screen.getByText("Completed response")).toBeInTheDocument();
    expect(screen.getAllByText("upstream timeout").length).toBeGreaterThan(0);
  });
});

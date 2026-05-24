import { describe, expect, it } from "vitest";

import { createGetDashboardMetricsResponse } from "./route";

describe("GET /api/dashboard/metrics", () => {
  it("returns dashboard metrics from normalized Inference rows", async () => {
    const response = await createGetDashboardMetricsResponse({
      getDashboardMetrics: async () => ({
        overview: {
          totalInferences: 2,
          successRate: 1,
          errorRate: 0,
          cancellationRate: 0,
          averageLatencyMs: 1500,
          p95LatencyMs: 2000,
        },
        latencyTrend: [
          {
            bucketStart: "2026-01-01T10:00:00.000Z",
            averageLatencyMs: 1500,
            averageTimeToFirstTokenMs: 400,
            inferenceCount: 2,
          },
        ],
        throughputTrend: [
          {
            bucketStart: "2026-01-01T10:00:00.000Z",
            inferenceCount: 2,
            totalTokens: 90,
          },
        ],
        recentErrors: [],
        recentInferences: [
          {
            id: "inf-1",
            status: "completed",
            modelGateway: "nvidia-nim",
            modelPublisher: "meta",
            modelId: "meta/llama-3.1-8b-instruct",
            latencyMs: 2000,
            timeToFirstTokenMs: 500,
            inputTokens: 12,
            outputTokens: 34,
            totalTokens: 46,
            createdAt: "2026-01-01T10:00:00.000Z",
            completedAt: "2026-01-01T10:00:02.000Z",
            telemetryPreview: "Hi there",
          },
        ],
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      overview: {
        totalInferences: 2,
        successRate: 1,
        errorRate: 0,
        cancellationRate: 0,
        averageLatencyMs: 1500,
        p95LatencyMs: 2000,
      },
      latencyTrend: [
        {
          bucketStart: "2026-01-01T10:00:00.000Z",
          averageLatencyMs: 1500,
          averageTimeToFirstTokenMs: 400,
          inferenceCount: 2,
        },
      ],
      throughputTrend: [
        {
          bucketStart: "2026-01-01T10:00:00.000Z",
          inferenceCount: 2,
          totalTokens: 90,
        },
      ],
      recentErrors: [],
      recentInferences: [
        {
          id: "inf-1",
          status: "completed",
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
          latencyMs: 2000,
          timeToFirstTokenMs: 500,
          inputTokens: 12,
          outputTokens: 34,
          totalTokens: 46,
          createdAt: "2026-01-01T10:00:00.000Z",
          completedAt: "2026-01-01T10:00:02.000Z",
          telemetryPreview: "Hi there",
        },
      ],
    });
  });

  it("returns a 500 when metrics cannot be loaded", async () => {
    const response = await createGetDashboardMetricsResponse({
      getDashboardMetrics: async () => {
        throw new Error("database unavailable");
      },
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Could not load dashboard metrics",
    });
  });
});

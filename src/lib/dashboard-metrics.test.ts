import { describe, expect, it } from "vitest";

import {
  getDashboardMetrics,
  type DashboardMetricsDb,
  type NormalizedInferenceRow,
} from "./dashboard-metrics";

function createInference(
  overrides: Partial<NormalizedInferenceRow> = {},
): NormalizedInferenceRow {
  return {
    id: "inference-1",
    conversationId: "conversation-1",
    modelGateway: "nvidia-nim",
    modelPublisher: "meta",
    modelId: "meta/llama-3.1-8b-instruct",
    status: "completed",
    createdAt: new Date("2026-01-01T10:00:00.000Z"),
    startedAt: new Date("2026-01-01T10:00:00.000Z"),
    firstTokenAt: new Date("2026-01-01T10:00:00.500Z"),
    completedAt: new Date("2026-01-01T10:00:02.000Z"),
    latencyMs: 2000,
    timeToFirstTokenMs: 500,
    inputTokens: 12,
    outputTokens: 34,
    totalTokens: 46,
    metadata: {
      inputPreview: "Hello",
      outputPreview: "Hi there",
    },
    assistantMessageId: "message-1",
    ...overrides,
  };
}

function createMockDashboardDb(inferences: NormalizedInferenceRow[]): DashboardMetricsDb {
  return {
    inference: {
      findMany: async ({ where }) => {
        let results = [...inferences];

        if (where?.createdAt?.gte) {
          const since = where.createdAt.gte as Date;
          results = results.filter((row) => row.createdAt >= since);
        }

        return results;
      },
    },
  };
}

describe("getDashboardMetrics", () => {
  it("computes overview rates for success, failure, and cancellation", async () => {
    const db = createMockDashboardDb([
      createInference({ id: "inf-1", status: "completed", latencyMs: 1000 }),
      createInference({
        id: "inf-2",
        status: "completed",
        latencyMs: 2000,
        createdAt: new Date("2026-01-01T11:00:00.000Z"),
      }),
      createInference({
        id: "inf-3",
        status: "failed",
        latencyMs: 1500,
        createdAt: new Date("2026-01-01T12:00:00.000Z"),
        metadata: { errorType: "Error", errorPreview: "timeout" },
      }),
      createInference({
        id: "inf-4",
        status: "cancelled",
        latencyMs: 800,
        createdAt: new Date("2026-01-01T13:00:00.000Z"),
      }),
    ]);

    const metrics = await getDashboardMetrics(db, {
      now: new Date("2026-01-02T00:00:00.000Z"),
      rangeHours: 48,
    });

    expect(metrics.overview).toEqual({
      totalInferences: 4,
      successRate: 0.5,
      errorRate: 0.25,
      cancellationRate: 0.25,
      averageLatencyMs: 1325,
      p95LatencyMs: 2000,
    });
  });

  it("aggregates token usage and handles missing token usage", async () => {
    const db = createMockDashboardDb([
      createInference({
        id: "inf-with-tokens",
        inputTokens: 10,
        outputTokens: 20,
        totalTokens: 30,
      }),
      createInference({
        id: "inf-missing-tokens",
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        createdAt: new Date("2026-01-01T11:00:00.000Z"),
      }),
    ]);

    const metrics = await getDashboardMetrics(db, {
      now: new Date("2026-01-02T00:00:00.000Z"),
      rangeHours: 48,
    });

    expect(metrics.throughputTrend).toEqual([
      {
        bucketStart: "2026-01-01T10:00:00.000Z",
        inferenceCount: 1,
        totalTokens: 30,
      },
      {
        bucketStart: "2026-01-01T11:00:00.000Z",
        inferenceCount: 1,
        totalTokens: 0,
      },
    ]);

    expect(metrics.recentInferences).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "inf-with-tokens",
          inputTokens: 10,
          outputTokens: 20,
          totalTokens: 30,
        }),
        expect.objectContaining({
          id: "inf-missing-tokens",
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
        }),
      ]),
    );
  });

  it("builds latency trends for total latency and time to first token", async () => {
    const db = createMockDashboardDb([
      createInference({
        id: "inf-1",
        latencyMs: 2000,
        timeToFirstTokenMs: 500,
        createdAt: new Date("2026-01-01T10:15:00.000Z"),
      }),
      createInference({
        id: "inf-2",
        latencyMs: 4000,
        timeToFirstTokenMs: 1000,
        createdAt: new Date("2026-01-01T10:45:00.000Z"),
      }),
      createInference({
        id: "inf-3",
        latencyMs: 1000,
        timeToFirstTokenMs: 250,
        createdAt: new Date("2026-01-01T11:30:00.000Z"),
      }),
    ]);

    const metrics = await getDashboardMetrics(db, {
      now: new Date("2026-01-02T00:00:00.000Z"),
      rangeHours: 48,
      bucketHours: 1,
    });

    expect(metrics.latencyTrend).toEqual([
      {
        bucketStart: "2026-01-01T10:00:00.000Z",
        averageLatencyMs: 3000,
        averageTimeToFirstTokenMs: 750,
        inferenceCount: 2,
      },
      {
        bucketStart: "2026-01-01T11:00:00.000Z",
        averageLatencyMs: 1000,
        averageTimeToFirstTokenMs: 250,
        inferenceCount: 1,
      },
    ]);
  });

  it("groups recent errors by error type and model identity", async () => {
    const db = createMockDashboardDb([
      createInference({
        id: "err-1",
        status: "failed",
        modelGateway: "nvidia-nim",
        modelPublisher: "meta",
        modelId: "meta/llama-3.1-8b-instruct",
        createdAt: new Date("2026-01-01T10:00:00.000Z"),
        completedAt: new Date("2026-01-01T10:00:01.000Z"),
        metadata: { errorType: "TimeoutError", errorPreview: "upstream timeout" },
      }),
      createInference({
        id: "err-2",
        status: "failed",
        modelGateway: "nvidia-nim",
        modelPublisher: "meta",
        modelId: "meta/llama-3.1-8b-instruct",
        createdAt: new Date("2026-01-01T11:00:00.000Z"),
        completedAt: new Date("2026-01-01T11:00:01.000Z"),
        metadata: { errorType: "TimeoutError", errorPreview: "upstream timeout again" },
      }),
      createInference({
        id: "err-3",
        status: "failed",
        modelGateway: "openai",
        modelPublisher: "openai",
        modelId: "gpt-4o-mini",
        createdAt: new Date("2026-01-01T12:00:00.000Z"),
        completedAt: new Date("2026-01-01T12:00:01.000Z"),
        metadata: { errorType: "RateLimitError", errorPreview: "429 too many requests" },
      }),
    ]);

    const metrics = await getDashboardMetrics(db, {
      now: new Date("2026-01-02T00:00:00.000Z"),
      rangeHours: 48,
    });

    expect(metrics.recentErrors).toEqual([
      {
        errorType: "RateLimitError",
        count: 1,
        modelGateway: "openai",
        modelPublisher: "openai",
        modelId: "gpt-4o-mini",
        lastOccurredAt: "2026-01-01T12:00:01.000Z",
        errorPreview: "429 too many requests",
      },
      {
        errorType: "TimeoutError",
        count: 2,
        modelGateway: "nvidia-nim",
        modelPublisher: "meta",
        modelId: "meta/llama-3.1-8b-instruct",
        lastOccurredAt: "2026-01-01T11:00:01.000Z",
        errorPreview: "upstream timeout again",
      },
    ]);
  });

  it("returns recent inference rows with telemetry previews across model identities", async () => {
    const db = createMockDashboardDb([
      createInference({
        id: "inf-meta",
        modelGateway: "nvidia-nim",
        modelPublisher: "meta",
        modelId: "meta/llama-3.1-8b-instruct",
        createdAt: new Date("2026-01-01T10:00:00.000Z"),
        metadata: { outputPreview: "Meta response" },
      }),
      createInference({
        id: "inf-openai",
        modelGateway: "openai",
        modelPublisher: "openai",
        modelId: "gpt-4o-mini",
        createdAt: new Date("2026-01-01T11:00:00.000Z"),
        metadata: { outputPreview: "OpenAI response" },
      }),
      createInference({
        id: "inf-failed",
        status: "failed",
        modelGateway: "anthropic",
        modelPublisher: "anthropic",
        modelId: "claude-3-haiku",
        createdAt: new Date("2026-01-01T12:00:00.000Z"),
        completedAt: new Date("2026-01-01T12:00:01.000Z"),
        latencyMs: null,
        metadata: { errorType: "Error", errorPreview: "provider unavailable" },
      }),
    ]);

    const metrics = await getDashboardMetrics(db, {
      now: new Date("2026-01-02T00:00:00.000Z"),
      rangeHours: 48,
      recentLimit: 10,
    });

    expect(metrics.recentInferences).toEqual([
      expect.objectContaining({
        id: "inf-failed",
        status: "failed",
        modelGateway: "anthropic",
        modelPublisher: "anthropic",
        modelId: "claude-3-haiku",
        telemetryPreview: "provider unavailable",
      }),
      expect.objectContaining({
        id: "inf-openai",
        modelGateway: "openai",
        telemetryPreview: "OpenAI response",
      }),
      expect.objectContaining({
        id: "inf-meta",
        modelGateway: "nvidia-nim",
        telemetryPreview: "Meta response",
      }),
    ]);
  });

  it("returns empty metrics when no inferences exist in the range", async () => {
    const db = createMockDashboardDb([]);

    const metrics = await getDashboardMetrics(db, {
      now: new Date("2026-01-02T00:00:00.000Z"),
      rangeHours: 24,
    });

    expect(metrics.overview).toEqual({
      totalInferences: 0,
      successRate: 0,
      errorRate: 0,
      cancellationRate: 0,
      averageLatencyMs: null,
      p95LatencyMs: null,
    });
    expect(metrics.latencyTrend).toEqual([]);
    expect(metrics.throughputTrend).toEqual([]);
    expect(metrics.recentErrors).toEqual([]);
    expect(metrics.recentInferences).toEqual([]);
  });
});

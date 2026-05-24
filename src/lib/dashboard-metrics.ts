import type { InferenceStatus, PrismaClient } from "@prisma/client";

export type NormalizedInferenceRow = {
  id: string;
  conversationId: string;
  modelGateway: string;
  modelPublisher: string;
  modelId: string;
  status: InferenceStatus;
  createdAt: Date;
  startedAt: Date | null;
  firstTokenAt: Date | null;
  completedAt: Date | null;
  latencyMs: number | null;
  timeToFirstTokenMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  metadata: unknown;
  assistantMessageId: string | null;
};

export type DashboardMetricsDb = Pick<PrismaClient, "inference">;

export type DashboardMetricsOptions = {
  now?: Date;
  rangeHours?: number;
  bucketHours?: number;
  recentLimit?: number;
};

export type DashboardOverview = {
  totalInferences: number;
  successRate: number;
  errorRate: number;
  cancellationRate: number;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
};

export type LatencyTrendBucket = {
  bucketStart: string;
  averageLatencyMs: number | null;
  averageTimeToFirstTokenMs: number | null;
  inferenceCount: number;
};

export type ThroughputTrendBucket = {
  bucketStart: string;
  inferenceCount: number;
  totalTokens: number;
};

export type RecentErrorGroup = {
  errorType: string;
  count: number;
  modelGateway: string;
  modelPublisher: string;
  modelId: string;
  lastOccurredAt: string;
  errorPreview: string | null;
};

export type RecentInferenceRow = {
  id: string;
  status: InferenceStatus;
  modelGateway: string;
  modelPublisher: string;
  modelId: string;
  latencyMs: number | null;
  timeToFirstTokenMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  createdAt: string;
  completedAt: string | null;
  telemetryPreview: string | null;
};

export type DashboardMetrics = {
  overview: DashboardOverview;
  latencyTrend: LatencyTrendBucket[];
  throughputTrend: ThroughputTrendBucket[];
  recentErrors: RecentErrorGroup[];
  recentInferences: RecentInferenceRow[];
};

const DEFAULT_RANGE_HOURS = 24;
const DEFAULT_BUCKET_HOURS = 1;
const DEFAULT_RECENT_LIMIT = 50;

function asMetadataRecord(metadata: unknown): Record<string, unknown> {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    return metadata as Record<string, unknown>;
  }

  return {};
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.ceil((p / 100) * sorted.length) - 1;

  return sorted[Math.max(0, index)] ?? null;
}

function bucketStartFor(date: Date, bucketHours: number): Date {
  const bucketMs = bucketHours * 60 * 60 * 1000;
  const startMs = Math.floor(date.getTime() / bucketMs) * bucketMs;

  return new Date(startMs);
}

function telemetryPreviewFromMetadata(metadata: unknown): string | null {
  const record = asMetadataRecord(metadata);

  for (const key of ["outputPreview", "errorPreview", "inputPreview"]) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }

  return null;
}

function errorTypeFromMetadata(metadata: unknown): string {
  const record = asMetadataRecord(metadata);
  const errorType = record.errorType;

  return typeof errorType === "string" && errorType.length > 0
    ? errorType
    : "UnknownError";
}

function buildOverview(inferences: NormalizedInferenceRow[]): DashboardOverview {
  const totalInferences = inferences.length;

  if (totalInferences === 0) {
    return {
      totalInferences: 0,
      successRate: 0,
      errorRate: 0,
      cancellationRate: 0,
      averageLatencyMs: null,
      p95LatencyMs: null,
    };
  }

  const completedCount = inferences.filter(
    (row) => row.status === "completed",
  ).length;
  const failedCount = inferences.filter((row) => row.status === "failed").length;
  const cancelledCount = inferences.filter(
    (row) => row.status === "cancelled",
  ).length;
  const latencies = inferences
    .map((row) => row.latencyMs)
    .filter((value): value is number => value !== null);

  return {
    totalInferences,
    successRate: completedCount / totalInferences,
    errorRate: failedCount / totalInferences,
    cancellationRate: cancelledCount / totalInferences,
    averageLatencyMs: average(latencies),
    p95LatencyMs: percentile(latencies, 95),
  };
}

function buildLatencyTrend(
  inferences: NormalizedInferenceRow[],
  bucketHours: number,
): LatencyTrendBucket[] {
  const buckets = new Map<
    string,
    { latencies: number[]; timeToFirstTokens: number[]; count: number }
  >();

  for (const row of inferences) {
    const bucketStart = bucketStartFor(row.createdAt, bucketHours).toISOString();
    const bucket = buckets.get(bucketStart) ?? {
      latencies: [],
      timeToFirstTokens: [],
      count: 0,
    };

    bucket.count += 1;

    if (row.latencyMs !== null) {
      bucket.latencies.push(row.latencyMs);
    }

    if (row.timeToFirstTokenMs !== null) {
      bucket.timeToFirstTokens.push(row.timeToFirstTokenMs);
    }

    buckets.set(bucketStart, bucket);
  }

  return [...buckets.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([bucketStart, bucket]) => ({
      bucketStart,
      averageLatencyMs: average(bucket.latencies),
      averageTimeToFirstTokenMs: average(bucket.timeToFirstTokens),
      inferenceCount: bucket.count,
    }));
}

function buildThroughputTrend(
  inferences: NormalizedInferenceRow[],
  bucketHours: number,
): ThroughputTrendBucket[] {
  const buckets = new Map<
    string,
    { inferenceCount: number; totalTokens: number }
  >();

  for (const row of inferences) {
    const bucketStart = bucketStartFor(row.createdAt, bucketHours).toISOString();
    const bucket = buckets.get(bucketStart) ?? {
      inferenceCount: 0,
      totalTokens: 0,
    };

    bucket.inferenceCount += 1;
    bucket.totalTokens += row.totalTokens ?? 0;
    buckets.set(bucketStart, bucket);
  }

  return [...buckets.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([bucketStart, bucket]) => ({
      bucketStart,
      inferenceCount: bucket.inferenceCount,
      totalTokens: bucket.totalTokens,
    }));
}

function buildRecentErrors(
  inferences: NormalizedInferenceRow[],
): RecentErrorGroup[] {
  const groups = new Map<string, RecentErrorGroup>();

  for (const row of inferences.filter((inference) => inference.status === "failed")) {
    const errorType = errorTypeFromMetadata(row.metadata);
    const key = [
      errorType,
      row.modelGateway,
      row.modelPublisher,
      row.modelId,
    ].join("|");
    const metadata = asMetadataRecord(row.metadata);
    const errorPreview =
      typeof metadata.errorPreview === "string" ? metadata.errorPreview : null;
    const occurredAt = (row.completedAt ?? row.createdAt).toISOString();
    const existing = groups.get(key);

    if (!existing) {
      groups.set(key, {
        errorType,
        count: 1,
        modelGateway: row.modelGateway,
        modelPublisher: row.modelPublisher,
        modelId: row.modelId,
        lastOccurredAt: occurredAt,
        errorPreview,
      });
      continue;
    }

    existing.count += 1;

    if (occurredAt > existing.lastOccurredAt) {
      existing.lastOccurredAt = occurredAt;
      existing.errorPreview = errorPreview ?? existing.errorPreview;
    }
  }

  return [...groups.values()].sort((left, right) =>
    right.lastOccurredAt.localeCompare(left.lastOccurredAt),
  );
}

function buildRecentInferences(
  inferences: NormalizedInferenceRow[],
  recentLimit: number,
): RecentInferenceRow[] {
  return [...inferences]
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .slice(0, recentLimit)
    .map((row) => ({
      id: row.id,
      status: row.status,
      modelGateway: row.modelGateway,
      modelPublisher: row.modelPublisher,
      modelId: row.modelId,
      latencyMs: row.latencyMs,
      timeToFirstTokenMs: row.timeToFirstTokenMs,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      totalTokens: row.totalTokens,
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
      telemetryPreview: telemetryPreviewFromMetadata(row.metadata),
    }));
}

export async function getDashboardMetrics(
  db: DashboardMetricsDb,
  options: DashboardMetricsOptions = {},
): Promise<DashboardMetrics> {
  const now = options.now ?? new Date();
  const rangeHours = options.rangeHours ?? DEFAULT_RANGE_HOURS;
  const bucketHours = options.bucketHours ?? DEFAULT_BUCKET_HOURS;
  const recentLimit = options.recentLimit ?? DEFAULT_RECENT_LIMIT;
  const since = new Date(now.getTime() - rangeHours * 60 * 60 * 1000);

  const inferences = (await db.inference.findMany({
    where: {
      createdAt: {
        gte: since,
      },
    },
  })) as NormalizedInferenceRow[];

  return {
    overview: buildOverview(inferences),
    latencyTrend: buildLatencyTrend(inferences, bucketHours),
    throughputTrend: buildThroughputTrend(inferences, bucketHours),
    recentErrors: buildRecentErrors(inferences),
    recentInferences: buildRecentInferences(inferences, recentLimit),
  };
}

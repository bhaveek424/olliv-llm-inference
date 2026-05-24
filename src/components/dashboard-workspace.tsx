"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { DashboardMetrics } from "@/lib/dashboard-metrics";

type LoadState = "loading" | "ready" | "error";

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function formatNumber(value: number | null, suffix = "") {
  if (value === null) {
    return "—";
  }

  return `${value.toLocaleString()}${suffix}`;
}

function formatTimestamp(value: string | null) {
  if (!value) {
    return "—";
  }

  return new Date(value).toLocaleString();
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export function DashboardWorkspace() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorTypeFilter, setErrorTypeFilter] = useState("all");
  const [modelGatewayFilter, setModelGatewayFilter] = useState("all");
  const [modelPublisherFilter, setModelPublisherFilter] = useState("all");
  const [modelIdFilter, setModelIdFilter] = useState("all");

  const loadMetrics = useCallback(async () => {
    setLoadState("loading");
    setErrorMessage(null);

    try {
      const response = await fetch("/api/dashboard/metrics");

      if (!response.ok) {
        setLoadState("error");
        setErrorMessage("Could not load dashboard metrics");
        return;
      }

      const data = (await response.json()) as DashboardMetrics;
      setMetrics(data);
      setLoadState("ready");
    } catch {
      setLoadState("error");
      setErrorMessage("Could not load dashboard metrics");
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const filteredErrors = useMemo(() => {
    if (!metrics) {
      return [];
    }

    return metrics.recentErrors.filter((error) => {
      if (errorTypeFilter !== "all" && error.errorType !== errorTypeFilter) {
        return false;
      }

      if (
        modelGatewayFilter !== "all" &&
        error.modelGateway !== modelGatewayFilter
      ) {
        return false;
      }

      if (
        modelPublisherFilter !== "all" &&
        error.modelPublisher !== modelPublisherFilter
      ) {
        return false;
      }

      if (modelIdFilter !== "all" && error.modelId !== modelIdFilter) {
        return false;
      }

      return true;
    });
  }, [
    metrics,
    errorTypeFilter,
    modelGatewayFilter,
    modelPublisherFilter,
    modelIdFilter,
  ]);

  const errorTypeOptions = useMemo(() => {
    if (!metrics) {
      return [];
    }

    return [...new Set(metrics.recentErrors.map((error) => error.errorType))];
  }, [metrics]);

  const modelGatewayOptions = useMemo(() => {
    if (!metrics) {
      return [];
    }

    return [...new Set(metrics.recentErrors.map((error) => error.modelGateway))];
  }, [metrics]);

  const modelPublisherOptions = useMemo(() => {
    if (!metrics) {
      return [];
    }

    return [
      ...new Set(metrics.recentErrors.map((error) => error.modelPublisher)),
    ];
  }, [metrics]);

  const modelIdOptions = useMemo(() => {
    if (!metrics) {
      return [];
    }

    return [...new Set(metrics.recentErrors.map((error) => error.modelId))];
  }, [metrics]);

  if (loadState === "loading") {
    return (
      <section className="dashboard-panel" aria-label="Observability dashboard">
        <p className="dashboard-loading">Loading dashboard metrics…</p>
      </section>
    );
  }

  if (loadState === "error" || !metrics) {
    return (
      <section className="dashboard-panel" aria-label="Observability dashboard">
        <p className="error-banner">{errorMessage ?? "Could not load dashboard metrics"}</p>
        <button type="button" onClick={() => void loadMetrics()}>
          Retry
        </button>
      </section>
    );
  }

  if (metrics.overview.totalInferences === 0) {
    return (
      <section className="dashboard-panel" aria-label="Observability dashboard">
        <div className="empty-state">
          <h2>No Inference telemetry yet</h2>
          <p>
            Run a Conversation or ingest lifecycle events to populate the
            observability dashboard.
          </p>
          <Link href="/">Go to Conversations</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-panel" aria-label="Observability dashboard">
      <div className="metric-grid">
        <article className="metric-card">
          <h2>Total Inferences</h2>
          <p>{formatNumber(metrics.overview.totalInferences)}</p>
        </article>
        <article className="metric-card">
          <h2>Success Rate</h2>
          <p>{formatPercent(metrics.overview.successRate)}</p>
        </article>
        <article className="metric-card">
          <h2>Error Rate</h2>
          <p>{formatPercent(metrics.overview.errorRate)}</p>
        </article>
        <article className="metric-card">
          <h2>Cancellation Rate</h2>
          <p>{formatPercent(metrics.overview.cancellationRate)}</p>
        </article>
        <article className="metric-card">
          <h2>Average Latency</h2>
          <p>{formatNumber(metrics.overview.averageLatencyMs, " ms")}</p>
        </article>
        <article className="metric-card">
          <h2>P95 Latency</h2>
          <p>{formatNumber(metrics.overview.p95LatencyMs, " ms")}</p>
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="dashboard-card">
          <header className="dashboard-card-header">
            <h2>Latency Trends</h2>
            <p>Total latency and time to first token by hour</p>
          </header>
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th scope="col">Bucket</th>
                  <th scope="col">Inferences</th>
                  <th scope="col">Avg Latency</th>
                  <th scope="col">Avg TTFT</th>
                </tr>
              </thead>
              <tbody>
                {metrics.latencyTrend.map((bucket) => (
                  <tr key={bucket.bucketStart}>
                    <td>{formatTimestamp(bucket.bucketStart)}</td>
                    <td>{bucket.inferenceCount}</td>
                    <td>{formatNumber(bucket.averageLatencyMs, " ms")}</td>
                    <td>{formatNumber(bucket.averageTimeToFirstTokenMs, " ms")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="dashboard-card">
          <header className="dashboard-card-header">
            <h2>Throughput Trends</h2>
            <p>Inferences and tokens over time</p>
          </header>
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th scope="col">Bucket</th>
                  <th scope="col">Inferences</th>
                  <th scope="col">Tokens</th>
                </tr>
              </thead>
              <tbody>
                {metrics.throughputTrend.map((bucket) => (
                  <tr key={bucket.bucketStart}>
                    <td>{formatTimestamp(bucket.bucketStart)}</td>
                    <td>{bucket.inferenceCount}</td>
                    <td>{formatNumber(bucket.totalTokens)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="dashboard-card">
        <header className="dashboard-card-header">
          <h2>Recent Errors</h2>
          <p>Grouped by error type and model identity</p>
        </header>

        <div className="dashboard-filters">
          <label>
            Error type
            <select
              value={errorTypeFilter}
              onChange={(event) => setErrorTypeFilter(event.target.value)}
            >
              <option value="all">All</option>
              {errorTypeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label>
            Model Gateway
            <select
              value={modelGatewayFilter}
              onChange={(event) => setModelGatewayFilter(event.target.value)}
            >
              <option value="all">All</option>
              {modelGatewayOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label>
            Model Publisher
            <select
              value={modelPublisherFilter}
              onChange={(event) => setModelPublisherFilter(event.target.value)}
            >
              <option value="all">All</option>
              {modelPublisherOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label>
            Model ID
            <select
              value={modelIdFilter}
              onChange={(event) => setModelIdFilter(event.target.value)}
            >
              <option value="all">All</option>
              {modelIdOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        {filteredErrors.length === 0 ? (
          <p className="dashboard-empty-section">No recent errors in this range.</p>
        ) : (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th scope="col">Error Type</th>
                  <th scope="col">Count</th>
                  <th scope="col">Model Gateway</th>
                  <th scope="col">Model Publisher</th>
                  <th scope="col">Model ID</th>
                  <th scope="col">Last Occurred</th>
                  <th scope="col">Preview</th>
                </tr>
              </thead>
              <tbody>
                {filteredErrors.map((error) => (
                  <tr
                    key={`${error.errorType}-${error.modelGateway}-${error.modelPublisher}-${error.modelId}`}
                  >
                    <td>{error.errorType}</td>
                    <td>{error.count}</td>
                    <td>{error.modelGateway}</td>
                    <td>{error.modelPublisher}</td>
                    <td>{error.modelId}</td>
                    <td>{formatTimestamp(error.lastOccurredAt)}</td>
                    <td>{error.errorPreview ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="dashboard-card">
        <header className="dashboard-card-header">
          <h2>Recent Inferences</h2>
          <p>Latest normalized Inference rows with telemetry previews</p>
        </header>
        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col">Model Gateway</th>
                <th scope="col">Model Publisher</th>
                <th scope="col">Model ID</th>
                <th scope="col">Latency</th>
                <th scope="col">Tokens</th>
                <th scope="col">Created</th>
                <th scope="col">Completed</th>
                <th scope="col">Telemetry Preview</th>
              </tr>
            </thead>
            <tbody>
              {metrics.recentInferences.map((inference) => (
                <tr key={inference.id}>
                  <td>{statusLabel(inference.status)}</td>
                  <td>{inference.modelGateway}</td>
                  <td>{inference.modelPublisher}</td>
                  <td>{inference.modelId}</td>
                  <td>{formatNumber(inference.latencyMs, " ms")}</td>
                  <td>
                    {inference.totalTokens !== null
                      ? inference.totalTokens
                      : "—"}
                  </td>
                  <td>{formatTimestamp(inference.createdAt)}</td>
                  <td>{formatTimestamp(inference.completedAt)}</td>
                  <td>{inference.telemetryPreview ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

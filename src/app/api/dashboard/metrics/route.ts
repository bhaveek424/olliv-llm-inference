import { getDashboardMetrics } from "@/lib/dashboard-metrics";
import { db } from "@/lib/db";

export type GetDashboardMetricsDependencies = {
  getDashboardMetrics: typeof getDashboardMetrics;
};

export async function createGetDashboardMetricsResponse(
  dependencies: GetDashboardMetricsDependencies,
) {
  try {
    const metrics = await dependencies.getDashboardMetrics(db);

    return Response.json(metrics);
  } catch {
    return Response.json({ error: "Could not load dashboard metrics" }, { status: 500 });
  }
}

export async function GET() {
  return createGetDashboardMetricsResponse({
    getDashboardMetrics: (client) => getDashboardMetrics(client),
  });
}

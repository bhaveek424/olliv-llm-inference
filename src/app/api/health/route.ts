import { checkApplicationHealth } from "@/lib/health";
import { checkDatabaseHealth } from "@/lib/database-health";
import { db } from "@/lib/db";

type HealthRouteDependencies = Parameters<typeof checkApplicationHealth>[0];

export async function createHealthResponse(dependencies: HealthRouteDependencies) {
  const health = await checkApplicationHealth(dependencies);

  return Response.json(health, {
    status: health.ok ? 200 : 503,
  });
}

export async function GET() {
  return createHealthResponse({
    database: () => checkDatabaseHealth(db),
  });
}

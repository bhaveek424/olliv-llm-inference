import { loadEnv } from "@/lib/env";

export function readIngestionAuthorizationHeader(request: Request) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return undefined;
  }

  return authorization.slice("Bearer ".length).trim();
}

export function isIngestionAuthorized(
  request: Request,
  expectedApiKey: string,
) {
  const providedKey = readIngestionAuthorizationHeader(request);

  return providedKey !== undefined && providedKey === expectedApiKey;
}

export function createUnauthorizedIngestionResponse() {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}

export function loadIngestionApiKey(source: NodeJS.ProcessEnv = process.env) {
  return loadEnv(source).INGESTION_API_KEY;
}

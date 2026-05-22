import { db } from "@/lib/db";
import {
  ingestInferenceLifecycleEvent,
  InvalidInferenceLifecycleEventError,
} from "@/lib/ingest-inference-lifecycle-event";
import {
  createUnauthorizedIngestionResponse,
  isIngestionAuthorized,
} from "@/lib/ingestion-auth";

export type PostInferenceEventDependencies = {
  isAuthorized: (request: Request) => boolean;
  ingestEvent: (payload: unknown) => ReturnType<typeof ingestInferenceLifecycleEvent>;
};

export async function parseRequestJsonBody(request: Request) {
  try {
    return { body: await request.json() };
  } catch {
    return {
      error: Response.json({ error: "Invalid JSON body" }, { status: 400 }),
    };
  }
}

export async function createPostInferenceEventResponse(
  body: unknown,
  dependencies: Pick<PostInferenceEventDependencies, "ingestEvent">,
) {
  try {
    const result = await dependencies.ingestEvent(body);

    return Response.json(result, {
      status: result.status === "created" ? 201 : 200,
    });
  } catch (error) {
    if (error instanceof InvalidInferenceLifecycleEventError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    throw error;
  }
}

export async function handlePostInferenceEvent(
  request: Request,
  dependencies: PostInferenceEventDependencies,
) {
  if (!dependencies.isAuthorized(request)) {
    return createUnauthorizedIngestionResponse();
  }

  const parsedBody = await parseRequestJsonBody(request);

  if ("error" in parsedBody && parsedBody.error) {
    return parsedBody.error;
  }

  return createPostInferenceEventResponse(parsedBody.body, dependencies);
}

function createPostInferenceEventDependencies(
  ingestionApiKey: string,
): PostInferenceEventDependencies {
  return {
    isAuthorized: (request) => isIngestionAuthorized(request, ingestionApiKey),
    ingestEvent: (payload) => ingestInferenceLifecycleEvent(db, payload),
  };
}

export async function POST(request: Request) {
  const ingestionApiKey = process.env.INGESTION_API_KEY;

  if (!ingestionApiKey) {
    return Response.json(
      { error: "Ingestion API is not configured" },
      { status: 503 },
    );
  }

  return handlePostInferenceEvent(
    request,
    createPostInferenceEventDependencies(ingestionApiKey),
  );
}

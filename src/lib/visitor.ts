import type { PrismaClient } from "@prisma/client";

export const VISITOR_ID_STORAGE_KEY = "olliv_visitor_id";
export const VISITOR_ID_HEADER = "X-Olliv-Visitor-Id";

export async function ensureVisitor(
  db: Pick<PrismaClient, "visitor">,
  visitorId: string,
) {
  return db.visitor.upsert({
    where: { id: visitorId },
    create: { id: visitorId },
    update: {},
    select: { id: true },
  });
}

export function readVisitorIdFromRequest(request: Request) {
  return request.headers.get(VISITOR_ID_HEADER)?.trim() || undefined;
}

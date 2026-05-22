import { VISITOR_ID_STORAGE_KEY } from "@/lib/visitor";

export function getOrCreateBrowserVisitorId(storage: Storage = localStorage) {
  const existingVisitorId = storage.getItem(VISITOR_ID_STORAGE_KEY);

  if (existingVisitorId) {
    return existingVisitorId;
  }

  const visitorId = crypto.randomUUID();
  storage.setItem(VISITOR_ID_STORAGE_KEY, visitorId);
  return visitorId;
}

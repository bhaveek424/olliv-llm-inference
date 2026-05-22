// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { getOrCreateBrowserVisitorId } from "./browser-visitor";
import { VISITOR_ID_STORAGE_KEY } from "./visitor";

describe("browser visitor identity", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("reuses the anonymous visitor ID stored in the browser", () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");

    expect(getOrCreateBrowserVisitorId()).toBe("visitor-1");
  });

  it("creates and stores an anonymous visitor ID when one does not exist", () => {
    const visitorId = getOrCreateBrowserVisitorId();

    expect(visitorId).toBeTruthy();
    expect(localStorage.getItem(VISITOR_ID_STORAGE_KEY)).toBe(visitorId);
  });
});

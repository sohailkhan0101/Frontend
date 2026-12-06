import { describe, it, expect, beforeEach } from "vitest";
import {
  isValidNext,
  getSafeNext,
  consumePendingNext,
  clearPendingNext,
  PENDING_NEXT_STORAGE_KEY,
} from "./safeNext";

// Provide polyfill/mock for sessionStorage in Node test runner environment
if (typeof globalThis.sessionStorage === "undefined") {
  const store = new Map<string, string>();
  globalThis.sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => store.set(key, String(val)),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
}

describe("safeNext utility", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  describe("isValidNext", () => {
    it("accepts valid alphanumeric job paths and slugs with hyphens", () => {
      expect(isValidNext("/jobs/usher-123")).toBe(true);
      expect(isValidNext("/jobs/1")).toBe(true);
      expect(isValidNext("/jobs/job-protocol-liaison-01")).toBe(true);
      expect(isValidNext("/jobs/VIP-HOST-2026")).toBe(true);
    });

    it("accepts worker application and invitation destinations", () => {
      for (const path of ["/applications", "/applications/123", "/invitations", "/invitations/123", "/jobs/123/apply"]) expect(isValidNext(path)).toBe(true);
    });

    it("rejects open redirects, protocol relative URLs and absolute domains", () => {
      expect(isValidNext("https://evil.com/jobs/123")).toBe(false);
      expect(isValidNext("http://evil.com")).toBe(false);
      expect(isValidNext("//evil.com/jobs/123")).toBe(false);
      expect(isValidNext("javascript:alert(1)")).toBe(false);
    });

    it("rejects path traversal and unauthorized subroutes", () => {
      expect(isValidNext("/jobs/../admin")).toBe(false);
      expect(isValidNext("/jobs/123/apply/edit")).toBe(false);
      expect(isValidNext("/jobs/123/edit")).toBe(false);
      expect(isValidNext("/jobs/")).toBe(false);
      expect(isValidNext("/jobs")).toBe(false);
      expect(isValidNext("/register")).toBe(false);
      expect(isValidNext("/login")).toBe(false);
    });

    it("rejects null, undefined, empty, and whitespace strings", () => {
      expect(isValidNext(null)).toBe(false);
      expect(isValidNext(undefined)).toBe(false);
      expect(isValidNext("")).toBe(false);
      expect(isValidNext("   ")).toBe(false);
    });
  });

  describe("getSafeNext", () => {
    it("extracts and mirrors valid next param from URLSearchParams", () => {
      const params = new URLSearchParams("?next=/jobs/usher-123");
      const result = getSafeNext(params);
      expect(result).toBe("/jobs/usher-123");
      expect(sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY)).toBe("/jobs/usher-123");
    });

    it("extracts and mirrors valid next param from raw query string", () => {
      const result = getSafeNext("?next=/jobs/job-protocol-liaison-01&source=share");
      expect(result).toBe("/jobs/job-protocol-liaison-01");
      expect(sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY)).toBe(
        "/jobs/job-protocol-liaison-01",
      );
    });

    it("ignores malicious next params and does not mirror them", () => {
      const result = getSafeNext("?next=https://malicious.site");
      expect(result).toBe(null);
      expect(sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY)).toBe(null);
    });

    it("falls back to mirrored session storage when next param is absent in URL", () => {
      sessionStorage.setItem(PENDING_NEXT_STORAGE_KEY, "/jobs/usher-123");
      const result = getSafeNext("");
      expect(result).toBe("/jobs/usher-123");
    });
  });

  describe("consumePendingNext and clearPendingNext", () => {
    it("returns and clears the stored pending next path upon consumption", () => {
      sessionStorage.setItem(PENDING_NEXT_STORAGE_KEY, "/jobs/usher-123");
      const consumed = consumePendingNext();
      expect(consumed).toBe("/jobs/usher-123");
      expect(sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY)).toBe(null);
    });

    it("clearPendingNext removes the key cleanly", () => {
      sessionStorage.setItem(PENDING_NEXT_STORAGE_KEY, "/jobs/usher-123");
      clearPendingNext();
      expect(sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY)).toBe(null);
    });
  });
});

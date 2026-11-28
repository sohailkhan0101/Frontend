import { describe, it, expect, beforeEach } from "vitest";
import { nextAfterSplash, JOBS_HOME } from "./routing";

class MockStorage implements Storage {
  private store: Record<string, string> = {};

  get length(): number {
    return Object.keys(this.store).length;
  }

  clear(): void {
    this.store = {};
  }

  getItem(key: string): string | null {
    return this.store[key] ?? null;
  }

  key(index: number): string | null {
    const keys = Object.keys(this.store);
    return keys[index] ?? null;
  }

  removeItem(key: string): void {
    delete this.store[key];
  }

  setItem(key: string, value: string): void {
    this.store[key] = String(value);
  }
}

describe("nextAfterSplash()", () => {
  let mockStorage: MockStorage;

  beforeEach(() => {
    mockStorage = new MockStorage();
  });

  it("returns '/language' when no language has been chosen yet", () => {
    expect(nextAfterSplash(mockStorage)).toBe("/language");
  });

  it("returns JOBS_HOME when 'preferred_locale' is stored as 'en'", () => {
    mockStorage.setItem("preferred_locale", "en");
    expect(nextAfterSplash(mockStorage)).toBe("/jobs");
  });

  it("returns JOBS_HOME when 'preferred_locale' is stored as 'ar'", () => {
    mockStorage.setItem("preferred_locale", "ar");
    expect(nextAfterSplash(mockStorage)).toBe(JOBS_HOME);
  });

  it("returns JOBS_HOME when 'matloob-language' is stored as 'ar'", () => {
    mockStorage.setItem("matloob-language", "ar");
    expect(nextAfterSplash(mockStorage)).toBe(JOBS_HOME);
  });

  it("returns '/language' when localStorage is unavailable or throws", () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error("SecurityError: Access is denied for this document");
      },
    } as unknown as Storage;

    expect(nextAfterSplash(throwingStorage)).toBe("/language");
    expect(nextAfterSplash(null)).toBe("/language");
  });
});

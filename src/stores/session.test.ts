import { afterEach, expect, it, vi } from "vitest";

const values = new Map<string, string>();
async function reloadTab() {
  vi.resetModules();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  return (await import("./session")).session;
}

afterEach(() => {
  values.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("restores an unexpired registration and drops the restricted token after exchange", async () => {
  const initial = await reloadTab();
  initial.set("registration", "restricted", 600);
  const restored = await reloadTab();
  expect(restored.get()).toMatchObject({ kind: "registration", token: "restricted" });
  restored.set("access", "access", 900);
  expect(values.has("matloob.session")).toBe(false);
  expect((await reloadTab()).get().kind).toBe("anonymous");
});

it("expires a restricted session on reload and clears it on explicit sign-out", async () => {
  vi.useFakeTimers();
  const initial = await reloadTab();
  initial.set("registration", "restricted", 1);
  vi.advanceTimersByTime(1001);
  const expired = await reloadTab();
  expect(expired.get().kind).toBe("anonymous");
  expired.set("registration", "replacement", 600);
  expired.clear();
  expect((await reloadTab()).get().kind).toBe("anonymous");
});

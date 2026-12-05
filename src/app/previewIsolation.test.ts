import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

it("opens preview with isolated account data even when registration is in progress", async () => {
  vi.stubGlobal("window", { location: { pathname: "/preview/admin/staff" } });
  const saved = JSON.stringify({
    kind: "registration",
    token: "live-registration",
    expiresAt: Date.now() + 60000,
  });
  const storage = {
    getItem: vi.fn(() => saved),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
  vi.stubGlobal("sessionStorage", storage);
  const { session } = await import("../stores/session");
  const { http, refreshAccess } = await import("../api/client");
  const { accountApi } = await import("../api/admin-staff.api");
  const network = vi.fn(() => {
    throw Error("Unexpected backend call");
  });
  http.defaults.adapter = network;
  expect(session.get().kind).toBe("anonymous");
  const accounts = accountApi(false);
  const [staff] = (await accounts.list("", 1, 10)).items;
  await accounts.access(staff.id, false, "Preview only", staff.row_version);
  expect((await accounts.detail(staff.id)).account_status).toBe("suspended");
  expect((await accounts.history(staff.id, 1)).items[0].reason).toBe(
    "Preview only",
  );
  await expect(refreshAccess()).rejects.toMatchObject({ status: 401 });
  session.clear();
  expect(network).not.toHaveBeenCalled();
  expect(storage.removeItem).not.toHaveBeenCalled();
  expect(storage.setItem).not.toHaveBeenCalled();
});

it("keeps an unauthenticated live Admin route on the protected transport", async () => {
  vi.stubGlobal("window", { location: { pathname: "/admin/staff" } });
  vi.stubGlobal("sessionStorage", {
    getItem: () => null,
    removeItem: () => {},
  });
  vi.stubEnv("VITE_API_BASE_URL", "/api/v1");
  try {
    const { request } = await import("../api/client");
    await expect(
      request({ url: "/admin/dashboard" }, z.object({}), "access"),
    ).rejects.toMatchObject({ status: 401 });
  } finally {
    vi.unstubAllEnvs();
  }
});

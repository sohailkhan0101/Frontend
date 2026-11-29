import { afterEach, expect, it, vi } from "vitest";
import { AxiosError, AxiosHeaders } from "axios";
import { http } from "./client";
import { staffApi } from "./admin-staff.api";
import { session } from "../stores/session";
import { authApi } from "./auth.api";
import { accountDestination } from "../features/auth/SessionStart";

const original = http.defaults.adapter;
const role = { code: "operations_admin", name_en: "Operations Admin", name_ar: "مسؤول العمليات" };
const created = { id: "db66adc4-326f-4b18-a215-be8dd6f30c48", email: "admin@example.test", role: role.code };
afterEach(() => {
  http.defaults.adapter = original;
  session.clear();
  vi.restoreAllMocks();
});

it("loads localized business roles and posts only the provisioning contract using access auth", async () => {
  session.set("access", "test-access", 600);
  http.defaults.adapter = async config => {
    expect(config.headers.get("Authorization")).toBe("Bearer test-access");
    const read = config.method === "get";
    expect(config.url).toBe(read ? "/auth/admins/roles" : "/auth/admins");
    if (!read) expect(JSON.parse(config.data)).toEqual({
      email: created.email, password: "sample-password", role: role.code,
    });
    return { config, status: read ? 200 : 201, statusText: "OK", headers: {}, data: read ? [role] : created };
  };
  expect(await staffApi.roles()).toEqual([role]);
  expect(await staffApi.create(created.email, "sample-password", "operations_admin")).toEqual(created);
});

it.each([403, 409])("propagates provisioning error %i without repeating the mutation", async status => {
  session.set("access", "test-access", 600);
  const adapter = vi.fn(async config => {
    throw new AxiosError("Rejected", undefined, config, undefined, {
      config, status, statusText: "Rejected", headers: new AxiosHeaders(), data: {},
    });
  });
  http.defaults.adapter = adapter;
  await expect(staffApi.create(created.email, "sample-password", "super_admin")).rejects.toMatchObject({ status });
  expect(adapter).toHaveBeenCalledTimes(1);
});

it("sends staff to administration without requesting worker onboarding", async () => {
  session.set("access", "test-access", 600);
  http.defaults.adapter = async config => {
    expect(config.url).toBe("/auth/me");
    return { config, status: 200, statusText: "OK", headers: {}, data: {
      id: created.id, email: created.email, phone_e164: null, account_status: "active", preferred_locale: "en",
      email_verified_at: null, phone_verified_at: null, must_change_password: false, session_id: created.id,
      session_expires_at: "2030-01-01T00:00:00Z", roles: [role.code], permissions: [],
    } };
  };
  const progress = vi.spyOn(authApi, "progress");
  expect(await accountDestination()).toBe("/admin");
  expect(progress).not.toHaveBeenCalled();
});

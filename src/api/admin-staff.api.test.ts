import { afterEach, expect, it, vi } from "vitest";
import { AxiosError, AxiosHeaders } from "axios";
import { http } from "./client";
import { staffApi, accountApi, dashboard } from "./admin-staff.api";
import { session } from "../stores/session";
import { authApi } from "./auth.api";
import { accountDestination } from "../features/auth/SessionStart";

const original = http.defaults.adapter;
const role = { code: "operations_admin", name_en: "Operations Admin", name_ar: "مسؤول العمليات" };
const created = { id: "db66adc4-326f-4b18-a215-be8dd6f30c48", email: "admin@example.test", roles: [role.code,"finance_admin"] };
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
      email: created.email, password: "sample-password", roles: [role.code,"finance_admin"],
    });
    return { config, status: read ? 200 : 201, statusText: "OK", headers: {}, data: read ? [role] : created };
  };
  expect(await staffApi.roles()).toEqual([role]);
  expect(await staffApi.create(created.email, "sample-password", ["operations_admin","finance_admin"])).toEqual(created);
});

it.each([403, 409])("propagates provisioning error %i without repeating the mutation", async status => {
  session.set("access", "test-access", 600);
  const adapter = vi.fn(async config => {
    throw new AxiosError("Rejected", undefined, config, undefined, {
      config, status, statusText: "Rejected", headers: new AxiosHeaders(), data: {},
    });
  });
  http.defaults.adapter = adapter;
  await expect(staffApi.create(created.email, "sample-password", ["super_admin"])).rejects.toMatchObject({ status });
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

it("pages the staff directory and loads all roles for an individual account", async () => {
  session.set("access", "staff", 600);
  const row = {
    id: created.id,
    email: created.email,
    roles: ["operations_admin", "finance_admin"],
    account_status: "active",
    row_version: 4,
  };
  const paths: string[] = [];
  http.defaults.adapter = async (config) => {
    paths.push(config.url!);
    if (config.url === "/auth/admins")
      expect(config.params).toEqual({ search: "staff", page: 2, page_size: 5 });
    return {
      config,
      data: config.params
        ? { items: [row], pagination: { total_items: 6 } }
        : row,
      status: 200,
      statusText: "OK",
      headers: {},
    };
  };
  expect((await staffApi.list(" staff ", 2, 5)).items).toEqual([row]);
  expect(await staffApi.detail(row.id)).toEqual(row);
  expect(paths).toEqual(["/auth/admins", "/auth/admins/" + row.id]);
});

it("uses the reviewed version and the complete role set for staff changes", async () => {
  session.set("access", "manager", 600);
  const row = {...created, account_status:"active", row_version:4};
  http.defaults.adapter = async config => {
    expect(config.method).toBe("patch");
    expect(config.url).toBe("/auth/admins/" + created.id + "/roles");
    expect(JSON.parse(config.data)).toEqual({roles:["finance_admin","operations_admin"],row_version:3});
    return {config, status:200, statusText:"OK", headers:{}, data:row};
  };
  expect(await staffApi.replaceRoles(created.id, ["finance_admin","operations_admin"], 3)).toEqual(row);
});

it("restores a pending worker using the account ID and reads independently paged history", async () => {
  session.set("access", "manager", 600);
  const worker = accountApi(true);
  const row = {...created, roles:["user"],account_status:"pending_verification",row_version:6};
  http.defaults.adapter = async config => {
    const history = config.url?.endsWith("/history");
    if (history) {
      expect(config.params).toEqual({page:2,page_size:20});
    } else {
      expect(config.url).toBe("/admin/worker-accounts/"+row.id+"/access");
      expect(JSON.parse(config.data)).toEqual({enabled:true,reason:"Resume registration",row_version:5});
    }
    return {config,status:200,statusText:"OK",headers:{},data:history?{items:[],pagination:{total_items:20}}:row};
  };
  expect((await worker.access(row.id,true,"Resume registration",5)).account_status).toBe("pending_verification");
  expect((await worker.history(row.id,2)).items).toEqual([]);
});

it("preserves returned zero metrics and omitted dashboard metrics", async () => {
  session.set("access", "reviewer", 600);
  http.defaults.adapter = async config => {
    expect(config.url).toBe("/admin/dashboard");
    return {config,status:200,statusText:"OK",headers:{},data:{pending_role_reviews:0}};
  };
  expect(await dashboard()).toEqual({pending_role_reviews:0});
});

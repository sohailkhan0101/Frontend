import { afterEach, expect, it } from "vitest";
import {
  AxiosError,
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from "axios";
import { http } from "./client";
import { roleText, searchRoles, type TaxonomyRole } from "./taxonomy.api";
import {
  locationScheduleApi,
  workPreferencesApi,
} from "./work-preferences.api";
import { workPreferencesSchema } from "../schemas/work-preferences.schema";
import { session } from "../stores/session";
const original = http.defaults.adapter;
const id = "a0af8f41-c6c3-4b28-b357-a1c0bd54c317";
const role: TaxonomyRole = {
  id,
  subcategory_id: id,
  profile_code: "TEST",
  slug: "test",
  name_en: "Event host",
  name_ar: "مضيف فعاليات",
  description_en: "Welcome guests",
  description_ar: "استقبال الضيوف",
  is_active: true,
  sort_order: 1,
};
const preference = {
  id,
  taxonomy_role_id: id,
  role,
  preference_rank: 1,
  experience_years: "2.5",
  row_version: 2,
};
const reply = (config: InternalAxiosRequestConfig, data: unknown) => ({
  config,
  data,
  status: 200,
  statusText: "OK",
  headers: new AxiosHeaders(),
});
afterEach(() => {
  http.defaults.adapter = original;
  session.clear();
});
it("requests exactly the first six active roles in server order with access auth", async () => {
  session.set("access", "test-access", 900);
  http.defaults.adapter = async (config) => {
    expect(config.url).toBe("/taxonomy/roles");
    expect(config.headers.get("Authorization")).toBe("Bearer test-access");
    expect(config.params).toEqual({
      page: 1,
      page_size: 6,
      is_active: true,
      include_deleted: false,
    });
    return reply(config, {
      items: [role],
      pagination: {
        page: 1,
        page_size: 6,
        total_items: 20,
        total_pages: 4,
        has_next: true,
        has_previous: false,
      },
    });
  };
  expect(await searchRoles("")).toEqual([role]);
});
it("collects every search result page, preserves server order, and deduplicates overlaps", async () => {
  session.set("access", "test-access", 900);
  const pages: number[] = [];
  const second = { ...role, id: "b0af8f41-c6c3-4b28-b357-a1c0bd54c317" };
  http.defaults.adapter = async (config) => {
    const page = config.params.page;
    pages.push(page);
    expect(config.params.search).toBe("مضيف");
    expect(config.params.page_size).toBe(100);
    return reply(config, {
      items: page === 1 ? [role] : [role, second],
      pagination: {
        page,
        page_size: 100,
        total_items: 101,
        total_pages: 2,
        has_next: page === 1,
        has_previous: page > 1,
      },
    });
  };
  expect(await searchRoles(" مضيف ")).toEqual([role, second]);
  expect(pages).toEqual([1, 2]);
});
it("browses the complete active catalogue with server role IDs", async () => {
  session.set("access", "test-access", 900);
  const second = { ...role, id: "b0af8f41-c6c3-4b28-b357-a1c0bd54c317" };
  http.defaults.adapter = async (config) => {
    const page = config.params.page;
    expect(config.params.search).toBeUndefined();
    expect(config.params.page_size).toBe(100);
    return reply(config, {
      items: [page === 1 ? role : second],
      pagination: {
        page,
        page_size: 100,
        total_items: 101,
        total_pages: 2,
        has_next: page === 1,
        has_previous: page === 2,
      },
    });
  };
  expect(await searchRoles("", undefined, true)).toEqual([role, second]);
});
it("stops a superseded search before fetching another result page", async () => {
  session.set("access", "test-access", 900);
  const controller = new AbortController();
  let count = 0;
  http.defaults.adapter = async (config) => {
    count++;
    controller.abort();
    return reply(config, {
      items: [role],
      pagination: {
        page: 1,
        page_size: 100,
        total_items: 101,
        total_pages: 2,
        has_next: true,
        has_previous: false,
      },
    });
  };
  await expect(searchRoles("host", controller.signal)).rejects.toBeDefined();
  expect(count).toBe(1);
});
it("uses backend Arabic content, falling back only when it is absent", () => {
  expect(roleText(role, "ar")).toEqual({
    name: role.name_ar,
    description: role.description_ar,
  });
  expect(
    roleText({ ...role, name_ar: null, description_ar: null }, "ar"),
  ).toEqual(roleText(role, "en"));
});
it("sends only role/experience on create and adds the current row version on edit", async () => {
  session.set("access", "test-access", 900);
  const seen: InternalAxiosRequestConfig[] = [];
  http.defaults.adapter = async (config) => {
    seen.push(config);
    return reply(config, preference);
  };
  expect((await workPreferencesApi.save(id, 2.5)).experience_years).toBe(2.5);
  await workPreferencesApi.save(id, null, 2);
  expect(seen.map((config) => config.method)).toEqual(["post", "patch"]);
  expect(seen.map((config) => JSON.parse(config.data))).toEqual([
    { taxonomy_role_id: id, experience_years: 2.5 },
    { taxonomy_role_id: id, experience_years: null, row_version: 2 },
  ]);
});
it("treats only role_preference_not_found as a new preference, not missing prerequisites", async () => {
  session.set("access", "test-access", 900);
  let code = "worker_not_found";
  http.defaults.adapter = async (config) => {
    throw new AxiosError("Missing", "ERR_BAD_REQUEST", config, undefined, {
      ...reply(config, { error: { code, message: "Missing" } }),
      status: 404,
    });
  };
  await expect(workPreferencesApi.get()).rejects.toMatchObject({ code });
  code = "role_preference_not_found";
  expect(await workPreferencesApi.get()).toBeNull();
});
it("does not automatically retry or replace a stale-version save", async () => {
  session.set("access", "test-access", 900);
  let count = 0;
  http.defaults.adapter = async (config) => {
    count++;
    throw new AxiosError("Conflict", "ERR_BAD_REQUEST", config, undefined, {
      ...reply(config, {
        error: { code: "stale_worker_data", message: "Changed" },
      }),
      status: 409,
    });
  };
  await expect(workPreferencesApi.save(id, 1, 1)).rejects.toMatchObject({
    status: 409,
    code: "stale_worker_data",
  });
  expect(count).toBe(1);
});
it("requires a role and enforces the backend experience bounds without requiring experience", () => {
  for (const experience of ["", "0", "0.5", "2", "999.9"])
    expect(
      workPreferencesSchema.safeParse({ roleId: id, experience }).success,
    ).toBe(true);
  for (const experience of ["-1", "1000", "1.25", "NaN", "1e2"])
    expect(
      workPreferencesSchema.safeParse({ roleId: id, experience }).success,
    ).toBe(false);
  expect(
    workPreferencesSchema.safeParse({ roleId: "", experience: "" }).success,
  ).toBe(false);
});

it("creates and revises city and time selections with the returned profile version", async () => {
  session.set("access", "worker", 900);
  let stored: Awaited<ReturnType<typeof locationScheduleApi.get>> = {
    cities: [],
    city_ids: [],
    time_periods: [],
    row_version: 1,
  };
  const methods: string[] = [];
  http.defaults.adapter = async (config) => {
    expect(config.url).toBe("/workers/me/work-preferences");
    methods.push(config.method!);
    if (config.data) {
      const body = JSON.parse(config.data);
      expect(body.row_version).toBe(stored.row_version);
      stored = { ...stored, ...body, row_version: stored.row_version + 1 };
    }
    return reply(config, stored);
  };
  let saved = await locationScheduleApi.get();
  saved = await locationScheduleApi.save(saved, [id], ["morning"]);
  saved = await locationScheduleApi.save(saved, [id], ["night"]);
  expect(saved.time_periods).toEqual(["night"]);
  expect(methods).toEqual(["get", "post", "patch"]);
});

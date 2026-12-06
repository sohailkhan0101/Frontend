import { afterEach, expect, it } from "vitest";
import { http } from "./client";
import { session } from "../stores/session";
import { discoveryApi } from "./discovery.api";

const original = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = original;
  session.clear();
});
const named = { id: "role", name_en: "Usher", name_ar: "مرشد" };
const card = {
  id: "opening",
  role: named,
  category: named,
  subcategory: named,
  timezone: "Asia/Riyadh",
  schedule_mode: "single_period",
  applications_are_open: true,
  venue_name_en: "Exhibition Hall",
};
const pagination = {
  page: 2,
  total_items: 24,
  total_pages: 2,
  has_next: false,
};

it.each([false, true])(
  "uses GET for ranked browsing and forwards worker access only when signed in (%s)",
  async (signedIn) => {
    if (signedIn) session.set("access", "worker-access", 300);
    const filters = {
      role_id: ["exact"],
      browse_role_id: "ranked",
      city_id: ["city", "second-city"],
      search: "صوت",
    };
    http.defaults.adapter = async (config) => {
      expect(config.method).toBe("get");
      expect(config.url).toBe("/jobs");
      expect(config.params).toEqual({ ...filters, page: 2, page_size: 16 });
      expect(
        new URL(
          http.getUri(config),
          "https://example.test",
        ).searchParams.getAll("city_id"),
      ).toEqual(["city", "second-city"]);
      expect(config.headers.get("Authorization")).toBe(
        signedIn ? "Bearer worker-access" : undefined,
      );
      return {
        config,
        status: 200,
        statusText: "OK",
        headers: {},
        data: { items: [card], pagination },
      };
    };
    const result = await discoveryApi.jobs(filters, 2);
    expect(result.items[0].venue_name_en).toBe("Exhibition Hall");
    expect(result.items[0]).not.toHaveProperty("compensation");
  },
);
it("checks eligibility only with an access session and keeps the advertised role supplied by the API", async () => {
  const result = {
    can_apply: false,
    code: "job_role_required",
    message: "Add Event Usher.",
    taxonomy_role_id: named.id,
    application_id: null,
  };
  let requests = 0;
  http.defaults.adapter = async (config) => {
    requests++;
    expect(config.method).toBe("get");
    expect(config.url).toBe("/jobs/opening/application-eligibility");
    expect(config.headers.get("Authorization")).toBe("Bearer worker-access");
    return { config, status: 200, statusText: "OK", headers: {}, data: result };
  };
  await expect(discoveryApi.eligibility("opening")).rejects.toMatchObject({
    status: 401,
  });
  expect(requests).toBe(0);
  session.set("access", "worker-access", 300);
  expect(await discoveryApi.eligibility("opening")).toEqual(result);
  expect(requests).toBe(1);
});

it.each([false, true])(
  "reads aggregate menus in the same access context as featured results (%s)",
  async (signedIn) => {
    if (signedIn) session.set("access", "worker-access", 300);
    const filters = { view: "all" as const, city_id: ["first", "second"] };
    const menus = {
      roles: [named],
      categories: [],
      regions: [],
      cities: [],
      industries: [],
      events: [],
      experience_levels: [],
      applications_open: [true],
    };
    http.defaults.adapter = async (config) => {
      const list = config.url === "/jobs";
      expect(config.params).toEqual(
        list
          ? {
              ...filters,
              include_featured: true,
              sort: "latest",
              page: 3,
              page_size: 16,
            }
          : filters,
      );
      expect(config.headers.get("Authorization")).toBe(
        signedIn ? "Bearer worker-access" : undefined,
      );
      const posting = {
        ...card,
        application_status: "open",
        is_featured: true,
      };
      return {
        config,
        status: 200,
        statusText: "OK",
        headers: {},
        data: list
          ? { items: [posting], featured: [posting], pagination }
          : menus,
      };
    };
    expect(await discoveryApi.menus(filters)).toEqual(menus);
    const result = await discoveryApi.jobs(filters, 3, undefined, {
      include_featured: true,
      sort: "latest",
    });
    expect(result.featured).toEqual(result.items);
    expect(result.featured?.[0].application_status).toBe("open");
  },
);

import { directoryPage } from "./directory";
import { afterEach, expect, it } from "vitest";
import { http } from "../../../api/client";
import { session } from "../../../stores/session";
import { taxonomyApi } from "./api";
import { previewCatalogue } from "./preview";
import { hierarchy, shared, related } from "./catalogue";

const adapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = adapter;
  session.clear();
});

it.each([...hierarchy, ...shared])(
  "uses the management and mutation contracts for %s",
  async (c) => {
    session.set("access", "test", 600);
    const calls: {
      url: string | undefined;
      method: string | undefined;
      data: Record<string, unknown>;
      params: unknown;
    }[] = [];
    http.defaults.adapter = async (config) => {
      calls.push({
        url: config.url,
        method: config.method,
        data: config.data ? JSON.parse(config.data) : {},
        params: config.params,
      });
      return {
        config,
        status: 200,
        statusText: "OK",
        headers: {},
        data: { id: "item", row_version: 3 },
      };
    };
    await taxonomyApi.save(c, { name_en: "Test", name_ar: "تجربة" });
    const row = await taxonomyApi.one(c, "item");
    await taxonomyApi.save(
      c,
      { name_en: "Renamed", row_version: row.row_version },
      row.id,
    );
    await taxonomyApi.remove(c, row);
    expect(calls.map((x) => [x.method, x.url])).toEqual([
      ["post", "/taxonomy/" + c],
      ["get", "/taxonomy/management/" + c + "/item"],
      ["patch", "/taxonomy/" + c + "/item"],
      ["delete", "/taxonomy/" + c + "/item"],
    ]);
    expect("code" in calls[0].data).toBe(c !== "roles");
    expect("slug" in calls[0].data).toBe(hierarchy.some((key) => key === c));
    expect(calls[2].data).toEqual({ name_en: "Renamed", row_version: 3 });
    expect(calls[3].params).toEqual({ row_version: 3 });
  },
);

it.each(["aliases", ...related] as const)(
  "uses link identity for %s updates and removal",
  async (c) => {
    session.set("access", "test", 600);
    const paths: string[] = [];
    http.defaults.adapter = async (config) => {
      paths.push(config.method + " " + config.url);
      return {
        config,
        status: 200,
        statusText: "OK",
        headers: {},
        data:
          config.url?.endsWith(c) && config.method === "get"
            ? []
            : { id: "link", row_version: 2 },
      };
    };
    await taxonomyApi.list(c, {}, "role");
    await taxonomyApi.save(c, {}, undefined, "role");
    const row = await taxonomyApi.one(c, "link", "role");
    await taxonomyApi.save(c, { row_version: 2 }, "link", "role");
    await taxonomyApi.remove(c, row, "role");
    const path = "roles/role/" + c;
    expect(paths).toEqual([
      "get /taxonomy/" + path,
      "post /taxonomy/" + path,
      "get /taxonomy/management/" + path + "/link",
      "patch /taxonomy/" + path + "/link",
      "delete /taxonomy/" + path + "/link",
    ]);
  },
);

it("finds a role by alias, hides an inactive branch, and rejects a stale edit", async () => {
  const db = previewCatalogue();
  const {
    rows: [role],
  } = await db.list("roles", { search: "Audio Visual Technician" });
  expect(role.profile_code).toBe("P001");
  const {
    rows: [category],
  } = await db.list("categories", {});
  await db.save(
    "categories",
    { row_version: category.row_version, is_active: false },
    category.id,
  );
  expect((await db.list("roles", {category_id:category.id})).total).toBe(0);
  expect((await db.list("roles", {})).total).toBeGreaterThan(0);
  await expect(db.remove("categories", category)).rejects.toMatchObject({
    status: 409,
  });
  const changed = await db.one("categories", category.id);
  await db.save(
    "categories",
    { row_version: changed.row_version, is_active: true },
    category.id,
  );
  expect((await db.list("roles", {})).rows[0].id).toBe(role.id);
});

it("pages active and inactive roles together for managers while viewers see active roles", async () => {
  const store = previewCatalogue();
  const roles = (await store.list("roles", {})).rows;
  for (const row of roles.slice(4)) await store.save("roles", {row_version:row.row_version,is_active:false},row.id);
  const ids = [];
  for (const page of [1,2,3]) {
    const listing = await directoryPage(store,"roles",{page,page_size:5},true);
    expect(listing.total).toBe(roles.length);
    ids.push(...listing.rows.map(row=>row.id));
  }
  expect(ids).toEqual(roles.map(row=>row.id));
  expect((await directoryPage(store,"roles",{page:1,page_size:5},false)).total).toBe(4);
});

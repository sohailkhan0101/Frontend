import { editableLinks, linkBaseline, saveLinks } from "./roleAssociations";
import { directoryPage } from "./directory";
import { afterEach, expect, it, vi } from "vitest";
import { http } from "../../../api/client";
import { session } from "../../../stores/session";
import { taxonomyApi } from "./api";
import { previewCatalogue } from "./preview";
import {
  createFields,
  recoverCreation,
  hierarchy,
  shared,
  related,
} from "./catalogue";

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
  expect((await db.list("roles", { category_id: category.id })).total).toBe(0);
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
  for (const row of roles.slice(4))
    await store.save(
      "roles",
      { row_version: row.row_version, is_active: false },
      row.id,
    );
  const ids = [];
  for (const page of [1, 2, 3]) {
    const listing = await directoryPage(
      store,
      "roles",
      { page, page_size: 5 },
      true,
    );
    expect(listing.total).toBe(roles.length);
    ids.push(...listing.rows.map((row) => row.id));
  }
  expect(ids).toEqual(roles.map((row) => row.id));
  expect(
    (await directoryPage(store, "roles", { page: 1, page_size: 5 }, false))
      .total,
  ).toBe(4);
});

it("resumes a role save after a later association fails without replaying successful writes", async () => {
  const store = previewCatalogue();
  const role = (await store.list("roles", { search: "P001" })).rows[0];
  const initial = await editableLinks(store, role.id);
  const baseline = linkBaseline(initial);
  const draft = {
    ...initial,
    skills: initial.skills!.slice(0, 1).map((r) => ({ ...r, is_core: false })),
    aliases: [
      ...initial.aliases!,
      { id: "draft", alias_term: "Audio specialist", locale: "en" },
    ],
  };
  const interrupted = {
    ...store,
    save: vi.fn<typeof store.save>(async (c, ...args) => {
      if (c === "aliases") throw new Error("Temporary failure");
      return store.save(c, ...args);
    }),
  };
  await expect(
    saveLinks(interrupted, role.id, draft, baseline),
  ).rejects.toThrow("Temporary failure");
  const retry = {
    ...store,
    save: vi.fn(store.save),
    remove: vi.fn(store.remove),
  };
  await saveLinks(retry, role.id, draft, baseline);
  expect(retry.remove).not.toHaveBeenCalled();
  expect(retry.save.mock.calls.map((call) => call[0])).toEqual(["aliases"]);
  const saved = await store.detail(role.id);
  expect(saved.links.skills).toHaveLength(1);
  expect(saved.links.skills![0].is_core).toBe(false);
  expect(saved.links.aliases!.at(-1)?.alias_term).toBe("Audio specialist");
});

it("reconciles a committed alias whose response was lost, including a subsequent rename", async () => {
  const store = previewCatalogue();
  const role = (await store.list("roles", {})).rows[0];
  const initial = await editableLinks(store, role.id);
  const baseline = linkBaseline(initial);
  const alias = { id: "draft", locale: "en", alias_term: "Vision crew" };
  const draft = { ...initial, aliases: [...initial.aliases!, alias] };
  const interrupted = {
    ...store,
    save: vi.fn<typeof store.save>(async (...args) => {
      await store.save(...args);
      throw new Error("Lost response");
    }),
  };
  await expect(
    saveLinks(interrupted, role.id, draft, baseline),
  ).rejects.toThrow("Lost response");
  alias.alias_term = "Vision technician";
  const retry = { ...store, save: vi.fn(store.save) };
  await saveLinks(retry, role.id, draft, baseline);
  expect(retry.save).toHaveBeenCalledTimes(1);
  const [, fields, linkId] = retry.save.mock.calls[0];
  expect(fields).toEqual({ alias_term: "Vision technician", row_version: 1 });
  expect(linkId).toBeTruthy();
  const saved = await editableLinks(store, role.id);
  expect(saved.aliases).toHaveLength(initial.aliases!.length + 1);
});

it("recovers the exact creation when names collide and identifiers survive a retry", async () => {
  const store = previewCatalogue();
  const fields = { name_en: "Stage", name_ar: "مسرح", is_active: false };
  await store.save("categories", createFields("categories", fields));
  const intent = createFields("categories", fields);
  const saved = await store.save("categories", intent);
  expect(createFields("categories", intent)).toEqual(intent);
  expect((await recoverCreation(store, "categories", intent))?.id).toBe(
    saved.id,
  );
});

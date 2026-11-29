import { afterEach, expect, it } from "vitest";
import { http } from "../../../api/client";
import { live } from "./data";
import { session } from "../../../stores/session";

const original = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = original;
  session.clear();
});
it("scopes event jobs and saves edited relationships with the loaded job revision", async () => {
  const calls: unknown[] = [];
  session.set("access", "fixture", 600);
  const job = { id: "j", row_version: 7, publication_status: "draft" };
  http.defaults.adapter = async (config) => {
    calls.push([
      config.method,
      config.url,
      config.params,
      config.data && JSON.parse(config.data),
    ]);
    const data =
      config.method === "get"
        ? { items: [job], pagination: { total_items: 1, has_next: false } }
        : job;
    return { config, data, status: 200, statusText: "OK", headers: {} };
  };
  const result = await live.list("jobs", "crew", 1, "e");
  await live.save("jobs", {
    country_id: "c",
    taxonomy_role_id: "r",
    event_id: "e",
    skill_ids: ["s1", "s2"],
    nationality_ids: ["c"],
  });
  await live.save("jobs", { skill_ids: [] }, result.items[0]);
  expect(calls).toEqual([
    [
      "get",
      "/admin/jobs",
      { search: "crew", page: 1, page_size: 12, event_id: "e" },
      undefined,
    ],
    [
      "post",
      "/admin/jobs",
      undefined,
      {
        country_id: "c",
        taxonomy_role_id: "r",
        event_id: "e",
        skill_ids: ["s1", "s2"],
        nationality_ids: ["c"],
      },
    ],
    ["patch", "/admin/jobs/j", undefined, { skill_ids: [], row_version: 7 }],
  ]);
});

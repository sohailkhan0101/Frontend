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

it("schedules and publishes with the revision returned by the preceding write", async () => {
  session.set("access", "fixture", 600);
  const job = { id: "crew", row_version: 3, publication_status: "draft" };
  const at = "2027-02-01T09:30:00+03:00";
  const calls: unknown[] = [];
  http.defaults.adapter = async (config) => {
    const body = JSON.parse(config.data);
    calls.push([config.method, config.url, body]);
    return {
      config,
      data: {
        ...job,
        row_version: body.row_version + 1,
        publication_status: body.publish_at ? "scheduled" : "published",
      },
      status: 200,
      statusText: "OK",
      headers: {},
    };
  };
  const scheduled = await live.publishJob(job, at);
  const published = await live.publishJob(scheduled);
  expect(published.publication_status).toBe("published");
  expect(calls).toEqual([
    ["post", "/admin/jobs/crew/schedule", { row_version: 3, publish_at: at }],
    ["post", "/admin/jobs/crew/publish", { row_version: 4 }],
  ]);
});

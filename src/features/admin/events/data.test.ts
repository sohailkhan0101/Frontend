import { afterEach, expect, it } from "vitest";
import { http } from "../../../api/client";
import { previewStore } from "./preview";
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

it("requires a future deadline strictly after the release instant", async () => {
  const { validRelease } = await import("./data");
  const now = Date.parse("2027-01-20T06:00:00Z");
  const deadline = "2027-01-20T10:00:00+03:00";
  expect(validRelease(deadline, undefined, now)).toBe(true);
  expect(validRelease(deadline, deadline, now)).toBe(false);
  expect(validRelease(deadline, "2027-01-20T09:00:00+03:00", now)).toBe(false);
  expect(validRelease(deadline, "2027-01-20T09:59:00+03:00", now)).toBe(true);
  expect(validRelease(deadline, undefined, Date.parse(deadline))).toBe(false);
});

it("separates application intake from publication and sends the saved version", async () => {
  session.set("access", "fixture", 600);
  const job = { id: "crew", row_version: 4, publication_status: "published" };
  const calls: unknown[] = [];
  http.defaults.adapter = async (config) => {
    calls.push([config.method, config.url, JSON.parse(config.data)]);
    return { config, data: job, status: 200, statusText: "OK", headers: {} };
  };
  await live.transition("jobs", job, "paused", "  Check staffing  ");
  await live.transition("events", { ...job, id: "expo" }, "publish", "");
  expect(calls).toEqual([
    [
      "patch",
      "/admin/jobs/crew/application-control",
      {
        row_version: 4,
        application_control: "paused",
        reason: "Check staffing",
      },
    ],
    ["post", "/admin/events/expo/publish", { row_version: 4 }],
  ]);
});

it("sends repeated directory parameters and keeps nested lists scoped to the event", async () => {
  session.set("access", "fixture", 600);
  let query = new URLSearchParams();
  http.defaults.adapter = async (config) => {
    query = new URL(http.getUri(config), "https://example.org").searchParams;
    return {
      config,
      data: { items: [], pagination: { total_items: 0, has_next: false } },
      status: 200,
      statusText: "OK",
      headers: {},
    };
  };
  await live.list("jobs", "", 2, "expo", "published", {
    role_id: ["a", "b"],
    experience_level_id: ["entry", "senior"],
    event_id: ["other"],
    applications_open: "false",
  });
  expect(query.getAll("experience_level_id")).toEqual(["entry", "senior"]);
  expect(query.getAll("role_id")).toEqual(["a", "b"]);
  expect(query.getAll("event_id")).toEqual(["expo"]);
  expect(query.get("applications_open")).toBe("false");
});

it("narrows sample jobs to the selected experience levels within an event", async () => {
  const filtered = await previewStore.list("jobs", "", 1, "coast", undefined, {
    experience_level_id: ["senior"],
  });
  expect(filtered.items.map(row => row.id)).toEqual(["coast-1"]);
  const cleared = await previewStore.list("jobs", "", 1, "coast");
  expect(cleared.pagination.total_items).toBe(2);
});

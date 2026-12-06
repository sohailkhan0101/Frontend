import { afterEach, expect, it } from "vitest";
import { http } from "../../api/client";
import { session } from "../../stores/session";
import { operations } from "./data";
import seed from "../../development/fixtures/operations.json";
const original = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = original;
  session.clear();
});
it("matches the M11 read and write contracts, including a 204 with no response body", async () => {
  session.set("access", "test", 3600);
  const j = seed.roster.jobs[0],
    m = j.workers[0],
    occ = m.occurrence_id,
    event = seed.roster.event_id,
    aid = m.assignment_id;
  const base = "/admin/assignments/" + aid,
    cancel = "/admin/jobs/" + j.job_id + "/staffing/";
  const receipt = { assignment_id: aid, row_version: 12, status: "assigned" };
  const affected = [{ assignment_id: aid, row_version: m.row_version }];
  const paging = { total_items: 1, total_pages: 1, has_next: false };
  const steps = [
    [
      "get",
      "/workers/me/assignments",
      { upcoming: false, page: 2, page_size: 10 },
      { items: [seed.booking], pagination: paging },
    ],
    [
      "get",
      "/workers/me/assignments/updates",
      { page: 1, page_size: 10 },
      { items: [seed.notice], pagination: paging },
    ],
    ["get", "/admin/events/" + event + "/roster", undefined, seed.roster],
    ["get", base + "/history", undefined, seed.initialHistory],
    [
      "post",
      base + "/revisions",
      { row_version: 9, contact_method: "phone_call", occurrence_ids: [occ] },
      { confirmation_id: "proposal", row_version: 10 },
    ],
    [
      "patch",
      base + "/revisions/proposal",
      { row_version: 10, status: "declined", reason: "Unavailable" },
      receipt,
    ],
    [
      "post",
      base + "/release",
      { row_version: 12, reason: "Unavailable", occurrence_id: occ },
      receipt,
    ],
    [
      "post",
      cancel + "occurrences/" + occ + "/cancel",
      { row_version: j.row_version, reason: "Closure", affected },
      "",
    ],
    [
      "post",
      cancel + "cancel",
      { row_version: j.row_version, reason: "Closure", affected },
      "",
    ],
  ] as const;
  let index = 0;
  http.defaults.adapter = async (config) => {
    const [method, url, input, data] = steps[index++];
    expect(config.url).toBe(url);
    expect(config.method).toBe(method);
    expect(config.headers.get("Authorization")).toBe("Bearer test");
    expect(method === "get" ? config.params : JSON.parse(config.data)).toEqual(
      input,
    );
    return {
      config,
      status: data === "" ? 204 : 200,
      statusText: "",
      headers: {},
      data,
    };
  };
  await operations.bookings(2, false);
  await operations.updates(1);
  const roster = await operations.roster(event);
  await operations.history(aid);
  await operations.propose(aid, {
    row_version: 9,
    contact_method: "phone_call",
    occurrence_ids: [occ],
  });
  await operations.respond(aid, "proposal", {
    row_version: 10,
    status: "declined",
    reason: "Unavailable",
  });
  await operations.release(aid, 12, "Unavailable", occ);
  await operations.cancel(roster.jobs[0], "Closure", occ);
  await operations.cancel(roster.jobs[0], "Closure");
  expect(index).toBe(steps.length);
});

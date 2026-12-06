import { afterEach, beforeEach, expect, it } from "vitest";
import { http } from "../../api/client";
import { session } from "../../stores/session";
import { hiring } from "./data";
import seed from "../../development/fixtures/hiring.json";
import { jobQuestions } from "../reviews/workerRole";
const original = http.defaults.adapter;
beforeEach(() => session.set("access", "worker-test", 300));
afterEach(() => {
  http.defaults.adapter = original;
  session.clear();
});
it("separates job questionnaire versions, bodyless submission, and worker-owned actions", async () => {
  const requests: {
    url: string | undefined;
    method: string | undefined;
    body: unknown;
  }[] = [];
  const a = seed.applicant_queue[0],
    f = seed.open_job[0],
    i = seed.inbox[0];
  const replies = [seed.open_job, f, a, seed.selected_single_period, a, i];
  http.defaults.adapter = async (config) => {
    expect(config.headers.get("Authorization")).toBe("Bearer worker-test");
    requests.push({
      method: config.method,
      url: config.url,
      body: config.data && JSON.parse(config.data),
    });
    return {
      config,
      status: 200,
      statusText: "OK",
      headers: {},
      data: replies.shift(),
    };
  };
  const [opened] = await jobQuestions.open("job");
  await jobQuestions.save("job", opened, { pickup: "Central station" });
  await hiring.submit("job");
  await hiring.detail("application");
  await hiring.withdraw("application", 8, "Unavailable");
  await hiring.reply("invitation", 2, "accepted");
  expect(requests).toEqual([
    { method: "post", url: "/workers/me/forms/job/job/open", body: undefined },
    {
      method: "patch",
      url: "/workers/me/forms/job/job/" + f.response_id,
      body: {
        row_version: f.row_version,
        answers: { pickup: "Central station" },
      },
    },
    { method: "post", url: "/jobs/job/applications", body: undefined },
    {
      method: "get",
      url: "/workers/me/applications/application",
      body: undefined,
    },
    {
      method: "post",
      url: "/workers/me/applications/application/withdraw",
      body: { row_version: 8, reason: "Unavailable" },
    },
    {
      method: "patch",
      url: "/workers/me/invitations/invitation",
      body: { row_version: 2, status: "accepted" },
    },
  ]);
});
it("finds an invitation on a later inbox page using only the owner collection", async () => {
  const pages: number[] = [];
  http.defaults.adapter = async (config) => {
    const p = config.params.page;
    pages.push(p);
    expect(config.url).toBe("/workers/me/invitations");
    return {
      config,
      status: 200,
      statusText: "OK",
      headers: {},
      data: {
        items: [seed.inbox[p - 1]],
        pagination: { total_items: 2, total_pages: 2, has_next: p === 1 },
      },
    };
  };
  expect((await hiring.invitation(seed.inbox[1].id))?.id).toBe(
    seed.inbox[1].id,
  );
  expect(pages).toEqual([1, 2]);
});
it("sends repeated preference filters and keeps selection dates separate from review decisions", async () => {
  const calls: string[] = [];
  http.defaults.adapter = async (config) => {
    calls.push(config.method + " " + config.url);
    if (config.url?.endsWith("invitation-candidates")) {
      const params = new URL(http.getUri(config), "https://example.test")
        .searchParams;
      expect(params.getAll("city_ids")).toEqual(["a", "b"]);
      expect(params.getAll("time_periods")).toEqual(["morning", "night"]);
      return {
        config,
        status: 200,
        statusText: "OK",
        headers: {},
        data: {
          items: seed.find_candidates,
          pagination: { total_items: 3, total_pages: 1, has_next: false },
        },
      };
    }
    return {
      config,
      status: 200,
      statusText: "OK",
      headers: {},
      data: seed.applicant_queue[0],
    };
  };
  await hiring.candidates("job", {
    city_ids: ["a", "b"],
    time_periods: ["morning", "night"],
  });
  await hiring.decision("a", "review", {
    status: "reserve",
    reserve_priority: 1,
    row_version: 2,
  });
  await hiring.decision("a", "proposals", {
    row_version: 3,
    occurrence_ids: ["night"],
    contact_method: "phone_call",
  });
  await hiring.decision("a", "confirmation", {
    row_version: 4,
    status: "accepted",
  });
  await hiring.decision("a", "select", {
    row_version: 5,
    occurrence_ids: ["night"],
  });
  expect(calls).toEqual([
    "get /admin/jobs/job/invitation-candidates",
    "patch /admin/applications/a/review",
    "post /admin/applications/a/proposals",
    "patch /admin/applications/a/confirmation",
    "post /admin/applications/a/select",
  ]);
});

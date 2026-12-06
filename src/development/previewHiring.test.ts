import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { previewHiring } from "./previewHiring";
import seed from "./fixtures/hiring.json";
import { hiring } from "../features/applications/data";
type Staffing = Awaited<ReturnType<typeof hiring.staffing>>;
const app = seed.applicant_queue[1],
  job = app.job_opportunity_id,
  path = "/admin/applications/" + app.id;
beforeEach(() => {
  const store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k),
    setItem: (k: string, v: string) => store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());
const get = (url: string) => previewHiring({ url });
const write = (url: string, method: string, data?: object) =>
  previewHiring({ url, method, data });
it("holds two overnight places, releases on decline, and assigns two places to one worker after revised acceptance", () => {
  const staffing = () => get("/admin/jobs/" + job + "/staffing") as Staffing;
  const dates = staffing()
    .occurrences.slice(0, 2)
    .map((o) => o.job_shift_occurrence_id);
  const proposal = {
    contact_method: "phone_call",
    occurrence_ids: dates,
    row_version: app.row_version,
  };
  write(path + "/proposals", "POST", proposal);
  expect(staffing().pending_slots).toBe(2);
  expect(() =>
    write(
      "/admin/applications/" + seed.applicant_queue[2].id + "/proposals",
      "POST",
      proposal,
    ),
  ).toThrow();
  write(path + "/confirmation", "PATCH", {
    row_version: 3,
    status: "declined",
  });
  expect(staffing().available_slots).toBe(3);
  write(path + "/proposals", "POST", {
    ...proposal,
    row_version: 4,
    pay_amount: "625.00",
  });
  write(path + "/confirmation", "PATCH", {
    row_version: 5,
    status: "accepted",
  });
  expect(staffing().pending_slots).toBe(2);
  expect(() =>
    write(path + "/select", "POST", {
      row_version: 6,
      occurrence_ids: dates.slice(0, 1),
    }),
  ).toThrow();
  write(path + "/select", "POST", { row_version: 6, occurrence_ids: dates });
  expect(staffing()).toMatchObject({
    available_slots: 1,
    assigned_slots: 2,
    distinct_assigned_workers: 1,
    pending_slots: 0,
  });
});
it("requires new acceptance after revising a single-period offer", () => {
  const a = seed.single_offer,
    base = "/admin/applications/" + a.id;
  write(base + "/proposals", "POST", {
    row_version: a.row_version,
    contact_method: "phone_call",
  });
  write(base + "/confirmation", "PATCH", {
    row_version: a.row_version + 1,
    status: "accepted",
  });
  write(base + "/proposals", "POST", {
    row_version: a.row_version + 2,
    contact_method: "phone_call",
    pay_amount: "125.00",
  });
  expect(() =>
    write(base + "/select", "POST", { row_version: a.row_version + 3 }),
  ).toThrow();
  write(base + "/confirmation", "PATCH", {
    row_version: a.row_version + 3,
    status: "accepted",
  });
  expect(
    write(base + "/select", "POST", { row_version: a.row_version + 4 }),
  ).toMatchObject({ status: "selected" });
});
it("accepts an invitation independently of submission and retains draft versions", () => {
  const invite = seed.inbox[0],
    eligibility = "/jobs/" + job + "/application-eligibility";
  write("/workers/me/invitations/" + invite.id, "PATCH", {
    row_version: 1,
    status: "accepted",
  });
  expect(get(eligibility)).toMatchObject({
    can_apply: true,
    application_id: null,
  });
  write("/workers/me/forms/job/" + job + "/open", "POST");
  expect(get(eligibility)).toMatchObject({
    can_apply: true,
    code: "eligible",
    application_id: expect.any(String),
  });
  expect(() => write("/jobs/" + job + "/applications", "POST")).toThrow();
});

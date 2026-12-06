import { beforeEach, describe, expect, it, vi } from "vitest";
import { previewGovernance } from "../../development/previewGovernance";
import seed from "../../development/fixtures/governance.json";
import * as C from "./contracts";
import { noticeDestination } from "./Worker";
import { isValidNext } from "../../lib/safeNext";
import { pageOf } from "./shared";
const read = (url: string, params = {}) => previewGovernance({ url, params });
const send = (url: string, method: string, data?: object) =>
  previewGovernance({ url, method, data });
beforeEach(() => {
  const db = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => db.get(k),
    setItem: (k: string, v: string) => db.set(k, v),
  });
  vi.stubGlobal("document", { documentElement: { lang: "en" } });
});
describe("Reporting, worker decisions and privacy cases", () => {
  it("preserves distinct worker counts and the selected report scope", () => {
    const base = "/admin/reports/operations",
      global = C.OperationalReport.parse(read(base));
    expect(global.distinct_assigned_workers).toBe(2);
    expect(
      global.jobs.reduce((a, j) => a + j.distinct_assigned_workers, 0),
    ).toBe(3);
    const scoped = C.OperationalReport.parse(
      read(base, {
        event_id: "15a0ceab-f21a-432a-ae07-000000000002",
        job_opportunity_id: seed.event.shifts[0].job_opportunity_id,
      }),
    );
    expect(scoped.distinct_assigned_workers).toBe(1);
    expect(
      scoped.shifts.every(
        (s) => s.job_opportunity_id === scoped.jobs[0].job_opportunity_id,
      ),
    ).toBe(true);
    expect(
      C.OperationalReport.parse(read(base, { event_id: "other" })).jobs,
    ).toEqual([]);
  });
  it("accepts only supported notice destinations and marks the exact notice read", () => {
    for (const path of [
      "https://other.test",
      "//other.test",
      "/admin/privacy-cases",
      "/assignments/../admin",
    ])
      expect(noticeDestination(path)).toBeNull();
    const url = "/workers/me/notifications",
      before = pageOf(C.Notice).parse(read(url, { page: 1, page_size: 2 }));
    const notice = before.items[0];
    expect(noticeDestination(notice.internal_path)).toBe(notice.internal_path);
    expect(isValidNext("/assignments/booking")).toBe(true);
    send(url + "/" + notice.id + "/read", "PATCH");
    send(url + "/" + notice.id + "/read", "PATCH");
    const after = pageOf(C.Notice).parse(read(url, { page_size: 2 }));
    expect(after.items.map((n) => n.id)).toEqual(before.items.map((n) => n.id));
    expect(after.items[0].read_at).toBeTruthy();
    expect(after.pagination.total_items).toBe(3);
  });
  it("keeps policy acceptance, explicit purpose decisions and historical evidence separate", () => {
    const url = "/workers/me/policies",
      state = C.PolicyState.parse(read(url)),
      d = state.outstanding_documents[0],
      accept = () =>
        send(url + "/" + d.version_id + "/acceptance", "POST", {
          locale: "en",
          action: d.required_action,
        });
    expect(accept()).toEqual(accept());
    const p = state.consent_purposes[0],
      decision = "/workers/me/consent-purposes/" + p.id + "/decisions";
    C.HistoryEntry.parse(
      send(decision, "POST", {
        locale: "ar",
        decision: "declined",
        row_version: p.row_version,
        previous_event_id: null,
      }),
    );
    expect(() =>
      send(decision, "POST", {
        locale: "en",
        decision: "granted",
        row_version: p.row_version,
        previous_event_id: null,
      }),
    ).toThrow();
    expect(
      pageOf(C.HistoryEntry)
        .parse(read("/workers/me/policy-history"))
        .items.map((r) => r.action),
    ).toEqual(["declined", d.required_action]);
    expect(
      C.PolicyState.parse(read(url)).outstanding_documents.some(
        (v) => v.version_id === d.version_id,
      ),
    ).toBe(false);
  });
  it("uses the case version, records identity, and keeps internal notes out of worker detail", () => {
    const a = "/admin/privacy-requests/" + seed.cases[0].id,
      w = "/workers/me/privacy-requests/" + seed.cases[0].id;
    const check = C.AdminDetail.parse(
      send(a + "/status", "PATCH", {
        row_version: 1,
        status: "identity_verification",
      }),
    );
    expect(() =>
      send(a + "/status", "PATCH", {
        row_version: check.row_version,
        status: "in_review",
      }),
    ).toThrow();
    send(a + "/identity-confirmation", "POST", { row_version: 2 });
    send(a + "/actions", "POST", { row_version: 3, note: "Internal note" });
    expect(() =>
      send(a + "/resolution", "POST", {
        row_version: 3,
        status: "completed",
        explanation: "Done",
      }),
    ).toThrow();
    send(a + "/resolution", "POST", {
      row_version: 4,
      status: "completed",
      explanation: "Work dates supplied.",
    });
    const owner = C.WorkerDetail.parse(read(w));
    expect(owner.resolution).toBe("Work dates supplied.");
    expect(owner).not.toHaveProperty("actions");
    expect(() => send(w + "/cancel", "POST", { row_version: 5 })).toThrow();
  });
  it("releases a hold independently of its target case and prevents a second release", () => {
    const h = seed.holds[0],
      url = "/admin/retention/holds/" + h.id + "/release",
      caseUrl = "/admin/privacy-requests/" + h.target_record_id,
      before = read(caseUrl);
    const released = C.Hold.parse(
      send(url, "POST", { row_version: h.row_version, reason: "Reviewed" }),
    );
    expect(released.status).toBe("released");
    expect(() =>
      send(url, "POST", { row_version: released.row_version, reason: "Again" }),
    ).toThrow();
    expect(read(caseUrl)).toEqual(before);
  });
});

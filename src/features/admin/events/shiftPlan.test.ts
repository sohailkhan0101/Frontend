import { expect, it } from "vitest";
import { live, record, type Entry } from "./data";
import { session } from "../../../stores/session";
import { http } from "../../../api/client";
import {
  copyShiftDate,
  invalidSchedule,
  newDate,
  occupiedDays,
  readShift,
  writePlan,
  type PlannedShift,
} from "./shiftPlan";
const group = (name: string, days: string[]): PlannedShift => ({
  key: name,
  name_en: name,
  name_ar: "وردية",
  occurrences: days.map(newDate),
});
it("copies the chosen overnight occurrence and protects days already in use", () => {
  const shift = group("Night", ["2027-03-12", "2027-03-13", "2027-03-15"]);
  const source = shift.occurrences[1];
  Object.assign(source, {
    id: "saved",
    starts_at: "2027-03-13T22:00:30+03:00",
    ends_at: "2027-03-14T02:30:30+03:00",
    break_minutes: 30,
    headcount_required: 7,
  });
  shift.occurrences[2].status = "cancelled";
  expect(occupiedDays(shift)).toEqual(new Set(["2027-03-12", "2027-03-13"]));
  const copy = copyShiftDate("2027-03-15", source);
  expect(copy.key).not.toBe(source.key);
  expect(copy.id).toBeUndefined();
  expect(copy).toMatchObject({
    starts_at: "2027-03-15T19:00:30.000Z",
    ends_at: "2027-03-15T23:30:30.000Z",
    break_minutes: 30,
    headcount_required: 7,
    status: "scheduled",
  });
});
it("sends named shifts in sequence and retains dated IDs on edits and cancellation", async () => {
  const prior = http.defaults.adapter;
  session.set("access", "fixture", 600);
  let job: Entry = {
    id: "job",
    row_version: 1,
    publication_status: "draft",
    shifts: [],
  };
  const calls: Array<{
    method: string;
    path: string;
    data: Record<string, unknown>;
  }> = [];
  http.defaults.adapter = async (config) => {
    const data = JSON.parse(config.data);
    calls.push({ method: config.method!, path: config.url!, data });
    expect(data.row_version).toBe(job.row_version);
    const groups = job.shifts ?? [];
    if (config.url!.endsWith("cancel")) {
      job = {
        ...job,
        shifts: groups.map((s) => ({
          ...s,
          occurrences: s.occurrences.map((o) =>
            o.id === "date-0-1" ? { ...o, status: "cancelled" } : o,
          ),
        })),
      };
    } else if (config.method === "post") {
      job = {
        ...job,
        shifts: [
          ...groups,
          {
            ...data,
            id: "group-" + groups.length,
            occurrences: data.occurrences.map((o: object, i: number) => ({
              ...o,
              id: "date-" + groups.length + "-" + i,
              status: "scheduled",
            })),
          },
        ],
      };
    } else {
      const updated = data.occurrences[0];
      expect(updated.id).toBe("date-0-0");
      job = {
        ...job,
        shifts: groups.map((g, i) =>
          i
            ? g
            : {
                ...g,
                occurrences: g.occurrences.map((o) =>
                  o.id === updated.id ? { ...o, ...updated } : o,
                ),
              },
        ),
      };
    }
    job = { ...job, row_version: job.row_version + 1 };
    return { config, data: job, status: 200, statusText: "OK", headers: {} };
  };
  try {
    const day = "2027-03-12",
      groups = [group("Morning", [day, "2027-03-14"]), group("Evening", [day])];
    const saved = await writePlan(job, groups, live, () => {});
    const edits = record.parse(saved).shifts!.map(readShift);
    edits[0].occurrences[0].headcount_required = 6;
    edits[0].occurrences[1].status = "pending_cancel";
    const updated = await writePlan(saved, edits, live, () => {});
    expect(calls.map((c) => [c.method, c.path, c.data.row_version])).toEqual([
      ["post", "/admin/jobs/job/shifts", 1],
      ["post", "/admin/jobs/job/shifts", 2],
      ["patch", "/admin/jobs/job/shifts/group-0", 3],
      ["post", "/admin/jobs/job/occurrences/date-0-1/cancel", 4],
    ]);
    expect(
      updated.shifts![0].occurrences.map((o) => [
        o.id,
        o.headcount_required,
        o.status,
      ]),
    ).toEqual([
      ["date-0-0", 6, "scheduled"],
      ["date-0-1", 1, "cancelled"],
    ]);
  } finally {
    http.defaults.adapter = prior;
    session.clear();
  }
});
it("accepts overnight shifts and rejects invalid duration, break or staffing", () => {
  const g = group("Night", ["2027-03-12"]),
    o = g.occurrences[0];
  o.starts_at = "2027-03-12T22:00:00+03:00";
  o.ends_at = "2027-03-13T02:00:00+03:00";
  expect(invalidSchedule([g])).toBe(false);
  o.break_minutes = 241;
  expect(invalidSchedule([g])).toBe(true);
  o.break_minutes = 0;
  o.headcount_required = 0;
  expect(invalidSchedule([g])).toBe(true);
  o.headcount_required = 2;
  o.ends_at = o.starts_at;
  expect(invalidSchedule([g])).toBe(true);
});

import type { Entry } from "./data";

export type Shift = NonNullable<Entry["shifts"]>[number];
type SavedDate = Shift["occurrences"][number];
export type PlannedDate = Omit<SavedDate, "id"> & { key: string; id?: string };
export type PlannedShift = Omit<Shift, "id" | "occurrences"> & {
  key: string;
  id?: string;
  occurrences: PlannedDate[];
};
export type ShiftBody = Pick<
  PlannedShift,
  "name_en" | "name_ar" | "instructions_en" | "instructions_ar"
> & {
  occurrences: Array<Omit<SavedDate, "status" | "id"> & { id?: string }>;
};
export function readShift(shift: Shift): PlannedShift {
  return {
    ...shift,
    key: shift.id,
    occurrences: shift.occurrences.map((o) => ({ ...o, key: o.id })),
  };
}
export function localDateTime(value: string) {
  const ms = Date.parse(value);
  return Number.isFinite(ms)
    ? new Date(ms + 10800000).toISOString().slice(0, 16)
    : "";
}
export function addDays(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function validDay(day: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().startsWith(day + "T")
  );
}
export function newDate(day: string): PlannedDate {
  return {
    key: crypto.randomUUID(),
    starts_at: day + "T08:00:00+03:00",
    ends_at: day + "T16:00:00+03:00",
    break_minutes: 0,
    headcount_required: 1,
    status: "scheduled",
  };
}
export function repeatOn(day: string, group: PlannedShift): PlannedDate {
  const source = group.occurrences.find((o) => o.status === "scheduled");
  return source && !invalidOccurrence(source)
    ? copyShiftDate(day, source)
    : newDate(day);
}
export function copyShiftDate(day: string, source: PlannedDate): PlannedDate {
  const sourceDay = localDateTime(source.starts_at).slice(0, 10);
  const delta = Date.parse(day) - Date.parse(sourceDay);
  return {
    key: crypto.randomUUID(),
    status: "scheduled",
    starts_at: new Date(Date.parse(source.starts_at) + delta).toISOString(),
    ends_at: new Date(Date.parse(source.ends_at) + delta).toISOString(),
    break_minutes: source.break_minutes,
    headcount_required: source.headcount_required,
  };
}

export function occupiedDays(group: PlannedShift) {
  return new Set(
    group.occurrences
      .filter((o) => o.status !== "cancelled")
      .map((o) => localDateTime(o.starts_at).slice(0, 10)),
  );
}
export function invalidOccurrence(o: PlannedDate) {
  if (o.status !== "scheduled") return false;
  const minutes = (Date.parse(o.ends_at) - Date.parse(o.starts_at)) / 60000;
  return (
    !validDay(o.ends_at.split("T")[0]) ||
    !Number.isFinite(minutes) ||
    minutes <= 0 ||
    !Number.isInteger(o.break_minutes) ||
    o.break_minutes < 0 ||
    o.break_minutes > minutes ||
    !Number.isInteger(o.headcount_required) ||
    o.headcount_required < 1
  );
}

export function invalidSchedule(groups: PlannedShift[]) {
  return groups.some(
    (g) =>
      !g.name_en.trim() ||
      !g.name_ar?.trim() ||
      g.name_en.length > 255 ||
      g.name_ar.length > 255 ||
      [g.instructions_en, g.instructions_ar].some(
        (s) => (s?.length ?? 0) > 4000,
      ) ||
      g.occurrences.some(invalidOccurrence),
  );
}
export function shiftBody(g: PlannedShift): ShiftBody {
  return {
    name_en: g.name_en.trim(),
    name_ar: g.name_ar?.trim(),
    instructions_en: g.instructions_en?.trim() || null,
    instructions_ar: g.instructions_ar?.trim() || null,
    occurrences: g.occurrences
      .filter((o) => o.status === "scheduled")
      .map(({ id, starts_at, ends_at, break_minutes, headcount_required }) => ({
        ...(id && { id }),
        starts_at,
        ends_at,
        break_minutes,
        headcount_required,
      })),
  };
}

type Writer = {
  saveShift: (job: Entry, body: ShiftBody, id?: string) => Promise<Entry>;
  cancelOccurrence: (job: Entry, id: string) => Promise<Entry>;
};
// Each mutation returns the new job revision. Checkpoint after every success
// so a later validation failure can be corrected without repeating a POST.
export async function writePlan(
  job: Entry,
  groups: PlannedShift[],
  writer: Writer,
  checkpoint: (job: Entry, groups: PlannedShift[]) => void,
) {
  let plan = [...groups];
  for (let index = 0; index < plan.length; index++) {
    const group = plan[index],
      original = job.shifts?.find((s) => s.id === group.id);
    const pending = new Set(
      group.occurrences
        .filter((o) => o.status === "pending_cancel")
        .map((o) => o.id),
    );
    const body = shiftBody(group);
    const previous = original && readShift(original);
    if (previous)
      previous.occurrences = previous.occurrences.filter(
        (o) => !pending.has(o.id),
      );
    if (
      previous &&
      JSON.stringify(shiftBody(previous)) === JSON.stringify(body)
    )
      continue;
    const oldIds = new Set(job.shifts?.map((s) => s.id));
    job = await writer.saveShift(job, body, group.id);
    const saved = job.shifts?.find((s) =>
      group.id ? s.id === group.id : !oldIds.has(s.id),
    );
    if (!saved) throw new Error("Invalid shift response");
    const updated = readShift(saved);
    for (const o of updated.occurrences)
      if (pending.has(o.id)) o.status = "pending_cancel";
    plan = plan.map((s, i) => (i === index ? updated : s));
    checkpoint(job, plan);
  }
  for (const group of plan)
    for (const o of group.occurrences) {
      if (!o.id || o.status !== "pending_cancel") continue;
      job = await writer.cancelOccurrence(job, o.id);
      plan = plan.map((s) =>
        s.id === group.id
          ? readShift(job.shifts!.find((r) => r.id === s.id)!)
          : s,
      );
      // Other pending cancellations in this group still need their own request.
      const updated = plan.find((s) => s.id === group.id)!;
      updated.occurrences.forEach((d) => {
        if (
          d.status === "scheduled" &&
          group.occurrences.some(
            (p) => p.id === d.id && p.status === "pending_cancel",
          )
        )
          d.status = "pending_cancel";
      });
      checkpoint(job, plan);
    }
  return job;
}

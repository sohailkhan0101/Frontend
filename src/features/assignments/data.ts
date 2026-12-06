import { z } from "zod";
import { request } from "../../api/client";
const str = z.string(),
  opt = str.nullish(),
  count = z.number(),
  names = { full_name_en: opt, full_name_ar: opt },
  title = { title_en: opt, title_ar: opt };
const period = z.object({
  occurrence_id: opt,
  starts_at: str,
  ends_at: str,
  shift_name_en: opt,
  shift_name_ar: opt,
});
const booking = z.object({
  ...title,
  assignment_id: str,
  event_name_en: opt,
  event_name_ar: opt,
  role_name_en: opt,
  role_name_ar: opt,
  venue_name_en: opt,
  venue_name_ar: opt,
  location_details_en: opt,
  location_details_ar: opt,
  timezone: str,
  periods: period.array(),
});
const update = z.object({
  id: str,
  assignment_id: str,
  title: str,
  message: str,
  created_at: str,
});
const pagination = z.object({
  total_pages: count,
  total_items: count,
  has_next: z.boolean(),
});
const pageOf = <T>(s: z.ZodType<T>) =>
  z.object({ items: s.array(), pagination });
const member = z.object({
  ...names,
  worker_profile_id: str,
  assignment_id: str,
  application_id: str,
  occurrence_id: opt,
  row_version: count,
  status: str,
  profile_needs_review: z.boolean(),
  role_needs_review: z.boolean(),
});
const occurrence = z.object({
  job_shift_occurrence_id: str,
  shift_name_en: opt,
  shift_name_ar: opt,
  starts_at: str,
  ends_at: str,
  status: str,
  headcount_required: count,
  assigned_count: count,
  pending_count: count,
  available_count: count.nullable(),
});
const job = z.object({
  ...title,
  job_id: str,
  row_version: count,
  timezone: str,
  publication_status: str,
  schedule_mode: str,
  work_starts_at: opt,
  work_ends_at: opt,
  required_slots: count.nullable(),
  assigned_slots: count,
  pending_slots: count,
  available_slots: count.nullable(),
  occurrences: occurrence.array(),
  workers: member.array(),
});
export type Job = z.infer<typeof job>;
export type Member = z.infer<typeof member>;
export type Booking = z.infer<typeof booking>;
export function impact(job: Job, occurrence?: string) {
  const affected = new Map<string, number>();
  for (const m of job.workers)
    if (
      (!occurrence || occurrence === m.occurrence_id) &&
      ["assigned", "pending_confirmation"].includes(m.status)
    )
      affected.set(m.assignment_id, m.row_version);
  return [...affected].map(([assignment_id, row_version]) => ({
    assignment_id,
    row_version,
  }));
}
const root = "/workers/me/assignments";
const path = (id: string) => "/admin/assignments/" + encodeURIComponent(id);
const read = <T>(url: string, s: z.ZodType<T>, params?: object) =>
  request({ url, params }, s, "access");
const write = <T>(
  method: "POST" | "PATCH",
  url: string,
  data: object,
  s: z.ZodType<T>,
) => request({ url, method, data }, s, "access", false);
const result = z.object({
  assignment_id: str,
  row_version: count,
  status: str,
});
export const operations = {
  bookings: (page: number, upcoming: boolean) =>
    read(root, pageOf(booking), { page, page_size: 10, upcoming }),
  async find(id: string) {
    for (let p = 1; ; p++) {
      const list = await operations.bookings(p, false);
      const found = list.items.find((b) => b.assignment_id === id);
      if (found || !list.pagination.has_next) return found ?? null;
    }
  },
  updates: (page: number) =>
    read(root + "/updates", pageOf(update), { page, page_size: 10 }),
  events: (page: number, search: string, page_size: number) =>
    read(
      "/admin/events",
      pageOf(z.object({ id: str, name_en: opt, name_ar: opt })),
      { page, page_size, search: search.trim() || undefined },
    ),
  roster: (id: string) =>
    read(
      "/admin/events/" + encodeURIComponent(id) + "/roster",
      z.object({
        event_id: str,
        distinct_assigned_workers: count,
        jobs: job.array(),
      }),
    ),
  history: (id: string) =>
    read(
      path(id) + "/history",
      z
        .object({
          occurrence_id: opt,
          shift_name_en: opt,
          shift_name_ar: opt,
          changed_by_email: opt,
          from_status: opt,
          to_status: str,
          changed_at: str,
          reason: opt,
        })
        .array(),
    ),
  propose: (
    id: string,
    data: {
      row_version: number;
      occurrence_ids: string[];
      contact_method: string;
      reason?: string;
      pay_basis?: string;
      pay_amount?: string;
    },
  ) =>
    write(
      "POST",
      path(id) + "/revisions",
      data,
      z.object({ confirmation_id: str, row_version: count }),
    ),
  respond: (
    id: string,
    confirmation: string,
    data: {
      row_version: number;
      status: "accepted" | "declined";
      reason?: string;
    },
  ) =>
    write(
      "PATCH",
      path(id) + "/revisions/" + encodeURIComponent(confirmation),
      data,
      result,
    ),
  release: (
    id: string,
    row_version: number,
    reason: string,
    occurrence_id?: string,
  ) =>
    write(
      "POST",
      path(id) + "/release",
      { row_version, reason, occurrence_id },
      result,
    ),
  cancel: (j: Job, reason: string, occurrence?: string) =>
    write(
      "POST",
      "/admin/jobs/" +
        encodeURIComponent(j.job_id) +
        "/staffing/" +
        (occurrence
          ? "occurrences/" + encodeURIComponent(occurrence) + "/"
          : "") +
        "cancel",
      { row_version: j.row_version, reason, affected: impact(j, occurrence) },
      z.union([z.literal(""), z.null(), z.undefined()]),
    ),
};

import { z } from "zod";
import { request } from "../../api/client";
import { responseSchema } from "../reviews/workerRole";
const text = z.string().nullish();
const title = { title_en: text, title_ar: text };
const names = { full_name_en: text, full_name_ar: text };
const version = { id: z.string(), row_version: z.number(), status: z.string() };
const period = z.object({
  occurrence_id: text,
  starts_at: z.string(),
  ends_at: z.string(),
  shift_name_en: text,
  shift_name_ar: text,
});
const application = z.object({
  ...version,
  ...title,
  job_opportunity_id: z.string(),
  role_name_en: text,
  role_name_ar: text,
  submitted_at: z.string(),
});
const detail = application.extend({
  timezone: z.string(),
  selected_periods: period.array(),
});
export const applicant = application.extend({
  ...names,
  worker_profile_id: z.string(),
  profile_approved: z.boolean(),
  role_approved: z.boolean(),
  profile_review_request_id: text,
  role_review_request_id: text,
  experience_years: z.coerce.string().nullish(),
  internal_notes: text,
  reserve_priority: z.number().nullish(),
});
export type Applicant = z.infer<typeof applicant>;
const invitation = z.object({
  ...version,
  ...title,
  ...names,
  job_opportunity_id: z.string(),
  worker_profile_id: z.string(),
  invited_at: z.string(),
  responded_at: text,
});
const candidate = z.object({ ...names, worker_profile_id: z.string() });
const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: item.array(),
    pagination: z.object({
      total_pages: z.number(),
      total_items: z.number(),
      has_next: z.boolean(),
    }),
  });
const option = z
  .object({ code: z.string(), name_en: z.string(), name_ar: z.string() })
  .array();
const staffing = z.object({
  timezone: z.string(),
  schedule_mode: z.string(),
  required_slots: z.number(),
  pending_slots: z.number(),
  assigned_slots: z.number(),
  available_slots: z.number(),
  distinct_assigned_workers: z.number(),
  occurrences: z
    .object({
      job_shift_occurrence_id: z.string(),
      shift_name_en: text,
      shift_name_ar: text,
      starts_at: z.string(),
      ends_at: z.string(),
      status: z.string(),
      headcount_required: z.number(),
      available_count: z.number(),
      pending_count: z.number(),
      assigned_count: z.number(),
    })
    .array(),
});
const confirmation = z.object({
  ...version,
  row_version: z.number().optional(),
  allocation_revision: z.number(),
  contact_method: z.string(),
  requested_at: z.string(),
  responded_at: text,
  terms_snapshot: z.object({
    currency_code: text,
    pay_basis: text,
    pay_amount: z.coerce.string().nullish(),
    timezone: z.string(),
    periods: period.array(),
  }),
});
type Params = Record<string, string | string[] | number | boolean | undefined>;
function get<T>(url: string, schema: z.ZodType<T>, params?: Params) {
  return request(
    { url, params, paramsSerializer: { indexes: null } },
    schema,
    "access",
  );
}
function write<T>(
  url: string,
  schema: z.ZodType<T>,
  method: "POST" | "PATCH",
  data?: object,
) {
  return request({ url, method, data }, schema, "access", false);
}
const worker = "/workers/me";
const job = (id: string) => "/admin/jobs/" + encodeURIComponent(id);
const app = (id: string) => "/admin/applications/" + encodeURIComponent(id);
export const hiring = {
  applications: (page: number) =>
    get(worker + "/applications", pageOf(application), { page, page_size: 10 }),
  detail: (id: string) =>
    get(worker + "/applications/" + encodeURIComponent(id), detail),
  invitations: (page: number) =>
    get(worker + "/invitations", pageOf(invitation), { page, page_size: 10 }),
  async invitation(id: string) {
    for (let page = 1; ; page++) {
      const result = await hiring.invitations(page);
      const match = result.items.find((v) => v.id === id);
      if (match || !result.pagination.has_next) return match ?? null;
    }
  },
  submit: (id: string) =>
    write(
      "/jobs/" + encodeURIComponent(id) + "/applications",
      application,
      "POST",
    ),
  withdraw: (id: string, row_version: number, reason?: string) =>
    write(
      worker + "/applications/" + encodeURIComponent(id) + "/withdraw",
      application,
      "POST",
      { row_version, reason },
    ),
  reply: (
    id: string,
    row_version: number,
    status: "accepted" | "declined",
    reason?: string,
  ) =>
    write(
      worker + "/invitations/" + encodeURIComponent(id),
      invitation,
      "PATCH",
      { row_version, status, reason },
    ),
  options: () =>
    get(
      "/admin/applications/options",
      z.object({
        application_statuses: option,
        review_statuses: option,
        contact_methods: option,
        confirmation_outcomes: option,
      }),
    ),
  candidates: (id: string, params: Params) =>
    get(job(id) + "/invitation-candidates", pageOf(candidate), params),
  sent: (id: string, params: Params) =>
    get(job(id) + "/invitations", pageOf(invitation), params),
  invite: (id: string, worker_profile_id: string) =>
    write(job(id) + "/invitations", invitation, "POST", { worker_profile_id }),
  queue: (id: string, params: Params) =>
    get(job(id) + "/applications", pageOf(applicant), params),
  applicant: (id: string) => get(app(id), applicant),
  staffing: (id: string) => get(job(id) + "/staffing", staffing),
  contact: (id: string) =>
    get(app(id) + "/contact", z.object({ email: text, phone_e164: text })),
  history: (id: string) =>
    get(
      app(id) + "/history",
      z
        .object({
          from_status: text,
          to_status: z.string(),
          changed_at: z.string(),
          changed_by_user_id: text,
          reason: text,
        })
        .array(),
    ),
  forms: (id: string) => get(app(id) + "/forms", responseSchema.array()),
  confirmations: (id: string) =>
    get(app(id) + "/confirmations", confirmation.array()),
  decision: (
    id: string,
    action: "review" | "proposals" | "confirmation" | "select",
    data: object,
  ) =>
    write(
      app(id) + "/" + action,
      applicant,
      action === "review" || action === "confirmation" ? "PATCH" : "POST",
      data,
    ),
};
export const activeStages = [
  "submitted",
  "under_review",
  "shortlisted",
  "reserve",
  "awaiting_confirmation",
];

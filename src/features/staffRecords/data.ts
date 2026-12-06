import {exportReport} from "../../api/reportExport";
import { z } from "zod";
import { request } from "../../api/client";
const s = z.string(),
  n = z.number(),
  opt = s.nullish();
const names = { full_name_en: opt, full_name_ar: opt },
  titles = { title_en: opt, title_ar: opt };
const pagination = z.object({ total_items: n, total_pages: n });
const page = <T>(schema: z.ZodType<T>) =>
  z.object({ items: schema.array(), pagination });
export const rating = z.object({
  id: s,
  ...titles,
  assignment_record_id: s,
  worker_profile_id: s,
  periods: z.object({ starts_at: s, ends_at: s }).array(),
  performance_score: n,
  behaviour_score: n,
  comments: opt,
  rated_by_user_id: s,
  assessor_email: opt,
  rated_at: s,
  row_version: n,
});
export type Rating = z.infer<typeof rating>;
const history = z.object({
  operation: s,
  actor_email: opt,
  changed_at: s,
  changed_fields: s.array(),
});
const money = z.union([s, n]).transform(String);
const financial = {
  amount: money,
  currency_code: s,
  payment_date: s,
  payment_method: s,
};
const receipt = z.object({
  id: s,
  original_filename: s,
  mime_type: s,
  size_bytes: n,
});
const revision = z.object({
  id: s,
  revision_number: n,
  record_status: s,
  ...financial,
  external_transaction_reference: opt,
  notes: opt,
  change_reason: opt,
  recorded_by_email: opt,
  recorded_at: s,
  attachments: receipt.array(),
});
const row = z.object({
  id: s,
  ...names,
  ...titles,
  ...financial,
  worker_profile_id: s,
  job_opportunity_id: opt,
  assignment_record_id: opt,
  assignment_shift_id: opt,
  shift_starts_at: opt,
  shift_ends_at: opt,
  current_revision_id: s,
  status: s,
});
export const payment = row.extend({ revisions: revision.array() });
export type Payment = z.infer<typeof payment>;
const work = z.object({
  ...titles,
  job_opportunity_id: s,
  assignment_record_id: s,
  assignment_shift_id: opt,
  shift_name_en: opt,
  shift_name_ar: opt,
  starts_at: opt,
  ends_at: opt,
  status: s,
});
const choice = z.object({ code: s, name_en: s, name_ar: opt });
const read = <T>(url: string, schema: z.ZodType<T>, params?: object) =>
  request({ url, params }, schema, "access");
const write = <T>(
  url: string,
  data: object,
  schema: z.ZodType<T>,
  method = "POST",
) => request({ url, data, method }, schema, "access", false);
const base = "/admin/finance/payments",
  lookup = "/admin/finance/lookups",
  id = encodeURIComponent;
const receipts = (p: string, r: string) =>
  base + "/" + id(p) + "/revisions/" + id(r) + "/receipts";
const binary = (url: string, params?: object) =>
  request({ url, params, responseType: "blob" }, z.instanceof(Blob), "access");
export const records = {
  ratings: (w: string, p: number, size = 10) =>
    read("/admin/workers/" + id(w) + "/ratings", page(rating), {
      page: p,
      page_size: size,
    }),
  createRating: (a: string, data: object) =>
    write("/admin/assignments/" + id(a) + "/ratings", data, rating),
  editRating: (r: string, data: object) =>
    write("/admin/ratings/" + id(r), data, rating, "PATCH"),
  history: (r: string) =>
    read("/admin/ratings/" + id(r) + "/history", history.array()),
  workers: (q: string) =>
    read(
      lookup + "/workers",
      page(z.object({ id: s, ...names, payment_method: opt })),
      { q: q || undefined, page: 1, page_size: 20 },
    ),
  work: (w: string) =>
    read(lookup + "/workers/" + id(w) + "/assignments", work.array()),
  methods: () => read(lookup + "/payment-methods", choice.array()),
  currencies: () => read("/reference-data/currencies", choice.array()),
  ledger: (filters: object, p: number, size: number) =>
    read(
      base,
      page(row).extend({
        totals: z
          .object({ currency_code: s, total_amount: money, payment_count: n })
          .array(),
      }),
      { ...filters, page: p, page_size: size },
    ),
  detail: (p: string) => read(base + "/" + id(p), payment),
  create: (data: object) => write(base, data, payment),
  correct: (p: string, data: object) =>
    write(base + "/" + id(p) + "/revisions", data, payment),
  void: (p: string, data: object) =>
    write(base + "/" + id(p) + "/void", data, payment),
  upload: (p: string, r: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return write(receipts(p, r), form, receipt);
  },
  file: (p: string, r: string, f: string, preview: boolean) =>
    binary(
      receipts(p, r) + "/" + id(f),
      preview ? { preview: true } : undefined,
    ),
  export: (filters: object, format: string) =>
    exportReport(base+"/export",filters,format),
};
export function validAmount(value: string) {
  return /^\d{1,10}(\.\d{1,2})?$/.test(value) && Number(value) > 0;
}
export async function findAssessment(
  worker: string,
  match: (r: Rating) => boolean,
) {
  for (let p = 1; ; p++) {
    const result = await records.ratings(worker, p, 50);
    const found = result.items.find(match);
    if (found || p >= result.pagination.total_pages) return found;
  }
}

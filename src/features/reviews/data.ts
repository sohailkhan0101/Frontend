import { z } from "zod";
import { request } from "../../api/client";

export const scopes = ["profile", "role"] as const;
export const statuses = [
  "pending_review",
  "under_review",
  "changes_requested",
  "approved",
  "cancelled",
] as const;
export type Scope = (typeof scopes)[number];
export type Status = (typeof statuses)[number];
const summary = z.object({
  id: z.string(),
  worker_profile_id: z.string(),
  review_scope: z.enum(scopes),
  status: z.enum(statuses),
  request_reason: z.string(),
  submitted_at: z.string(),
  row_version: z.number(),
  assigned_to_user_id: z.string().nullish(),
  worker_role_preference_id: z.string().nullish(),
});
const queueItem = summary.extend({
  full_name_en: z.string().nullable(),
  full_name_ar: z.string().nullable(),
});
const correction = z.object({
  field_key: z.string(),
  instruction: z.string(),
  target_record_id: z.string().nullish(),
});
const action = z.object({
  action_type: z.string(),
  actor_user_id: z.string().nullable(),
  occurred_at: z.string(),
  to_status: z.string().nullable(),
  review_worker_submission_id: z.string().nullable(),
});
const worker = summary.extend({
  submission_id: z.string(),
  revision: z.number(),
  corrections: correction.array(),
  history: action.array(),
});
const detail = worker.extend({
  requires_resubmission: z.boolean().default(false),
  submitted_details: z.record(z.string(), z.unknown()).nullable(),
  changes: z
    .array(
      z.object({
        path: z.string().array(),
        before: z.unknown(),
        after: z.unknown(),
      }),
    )
    .nullable(),
});
const notification = z.object({
  id: z.string(),
  review_id: z.string(),
  title: z.string(),
  message: z.string(),
  created_at: z.string(),
});
export type QueueItem = z.infer<typeof queueItem>;
export type Review = z.infer<typeof detail>;
export type Correction = z.infer<typeof correction>;
export function reviewCorrections(corrections: Correction[]) {
  return corrections;
}
export function reviewChanges(changes: Review["changes"]) {
  return (
    changes?.filter(
      ({ path }) => !(path[0] === "forms" && path.at(-1) === "response_id"),
    ) ?? []
  );
}
export type Decision = "start" | "approve" | "request-changes";
export type Filters = {
  scope: Scope;
  taxonomy_role_id?: string;
  search?: string;
  status?: Status;
  offset: number;
  limit: number;
};
export type Summary = z.infer<typeof summary>;
const base = "/admin/reviews",
  mine = "/workers/me/reviews";
export const reviewsApi = {
  queue: (params: Filters) =>
    request({ url: base, params }, queueItem.array(), "access"),
  read: (id: string, view: "full" | "changes" = "full", submission?: string) =>
    request(
      {
        url: base + "/" + encodeURIComponent(id),
        params: { view, submission_id: submission },
      },
      detail,
      "access",
    ),
  decide: (
    id: string,
    event: Decision,
    revision: Pick<Review, "row_version" | "submission_id">,
    corrections?: Correction[],
  ) =>
    request(
      {
        url: base + "/" + encodeURIComponent(id) + "/" + event,
        method: "POST",
        data: {
          submission_id: revision.submission_id,
          row_version: revision.row_version,
          ...(event === "request-changes" ? { corrections } : {}),
        },
      },
      summary,
      "access",
      false,
    ),
  document: (review: string, document: string, submission: string) =>
    request(
      {
        url:
          base +
          "/" +
          encodeURIComponent(review) +
          "/documents/" +
          encodeURIComponent(document),
        params: { submission_id: submission },
        responseType: "blob",
      },
      z.instanceof(Blob),
      "access",
    ),
  formFile: (response: string, document: string) =>
    request(
      {
        url:
          "/admin/form-responses/" +
          encodeURIComponent(response) +
          "/files/" +
          encodeURIComponent(document),
        responseType: "blob",
      },
      z.instanceof(Blob),
      "access",
    ),
  bank: (worker: string) =>
    request(
      {
        url: "/admin/workers/" + encodeURIComponent(worker) + "/bank-accounts",
      },
      z.array(
        z.object({
          bank_name: z.string(),
          iban: z.string(),
          account_holder_name: z.string(),
          review_status: z.string(),
          is_current: z.boolean(),
        }),
      ),
      "access",
    ),
  mine: (offset: number, limit: number) =>
    request(
      { url: mine, params: { offset, limit } },
      summary.array(),
      "access",
    ),
  own: (id: string) =>
    request({ url: mine + "/" + encodeURIComponent(id) }, worker, "access"),
  notifications: (offset: number, limit: number) =>
    request(
      { url: mine + "/notifications", params: { offset, limit } },
      notification.array(),
      "access",
    ),
  amend: () =>
    request(
      { url: mine + "/profile/amend", method: "POST" },
      z.unknown(),
      "access",
      false,
    ),
};
export type AdminStore = Pick<
  typeof reviewsApi,
  "queue" | "read" | "decide" | "document"
>;
export const words: Record<string, [string, string]> = {
  profile: ["Profile review", "مراجعة الملف"],
  role: ["Role review", "مراجعة الدور"],
  pending_review: ["Pending review", "قيد الانتظار"],
  under_review: ["Under review", "قيد المراجعة"],
  changes_requested: ["Changes requested", "تعديلات مطلوبة"],
  approved: ["Approved", "تمت الموافقة"],
  cancelled: ["Cancelled", "ملغى"],
  information_changed: ["Profile amendment", "تعديل الملف"],
  role_added: ["Additional role", "دور إضافي"],
  request_changes: ["Changes requested", "تعديلات مطلوبة"],
  contacts: ["Contact details", "بيانات التواصل"],
  initial_submission: ["Initial submission", "تقديم أولي"],
  additional_role: ["Additional role", "دور إضافي"],
  submitted: ["Submitted", "تم التقديم"],
  started: ["Review started", "بدأت المراجعة"],
  resubmitted: ["Resubmitted", "أعيد التقديم"],
  amendment: ["Amendment", "تعديل"],
  start: ["Start review", "بدء المراجعة"],
  approve: ["Approve", "موافقة"],
  "request-changes": ["Request changes", "طلب تعديلات"],
  personal: ["Personal details", "البيانات الشخصية"],
  contact: ["Contact details", "بيانات التواصل"],
  full_name_en: ["English full name", "الاسم الكامل بالإنجليزية"],
  full_name_ar: ["Arabic full name", "الاسم الكامل بالعربية"],
  identity_document: ["Identity document", "وثيقة الهوية"],
  document_id: ["Document copy", "نسخة المستند"],
  document_number: ["Document number", "رقم المستند"],
  document_type: ["Document type", "نوع المستند"],
  passport: ["Passport", "جواز السفر"],
  national_id: ["National ID", "الهوية الوطنية"],
  date_of_birth: ["Date of birth", "تاريخ الميلاد"],
  expiry_date: ["Expiry date", "تاريخ الانتهاء"],
  mobile_number: ["Mobile number", "رقم الجوال"],
  email: ["Email", "البريد الإلكتروني"],
  work_preferences: ["Work preferences", "تفضيلات العمل"],
  experience_years: ["Years of experience", "سنوات الخبرة"],
  approval_status: ["Approval status", "حالة الموافقة"],
  gender: ["Gender", "الجنس"],
  male: ["Male", "ذكر"],
  female: ["Female", "أنثى"],
  preferred_work_times: ["Preferred work times", "أوقات العمل المفضلة"],
  morning: ["Morning", "صباحاً"],
  evening: ["Evening", "مساءً"],
  forms: ["Questionnaire", "الاستبيان"],
  yes: ["Yes", "نعم"],
  no: ["No", "لا"],
  true: ["Yes", "نعم"],
  false: ["No", "لا"],
  taxonomy_role_id: ["Occupational role", "الدور المهني"],
  nationality_id: ["Nationality", "الجنسية"],
  city_ids: ["Preferred cities", "المدن المفضلة"],
  bank_accounts: ["Bank accounts", "الحسابات المصرفية"],
  height_cm: ["Height (cm)", "الطول (سم)"],
  weight_kg: ["Weight (kg)", "الوزن (كجم)"],
  current_account: ["Current account", "الحساب الحالي"],
  nationality_country_id: ["Country of nationality", "دولة الجنسية"],
  nationality_country: ["Country of nationality", "دولة الجنسية"],
  residence_country: ["Country of residence", "دولة الإقامة"],
  region: ["Region", "المنطقة"],
  city: ["City", "المدينة"],
  personal_details: ["Personal details", "البيانات الشخصية"],
  education_level: ["Education level", "المستوى التعليمي"],
  identity_type: ["Document type", "نوع المستند"],
  expires_on: ["Expiry date", "تاريخ الانتهاء"],
  issued_on: ["Issue date", "تاريخ الإصدار"],
  identity_scan_document_id: ["Document copy", "نسخة المستند"],
  phone_e164: ["Mobile number", "رقم الجوال"],
  account_holder_name_masked: ["Account holder", "صاحب الحساب"],
  documents: ["Supporting documents", "الوثائق الداعمة"],
  bank_account: ["Bank account", "الحساب المصرفي"],
  country_id: ["Country", "الدولة"],
  residence_country_id: ["Country of residence", "دولة الإقامة"],
  region_id: ["Region", "المنطقة"],
  city_id: ["City", "المدينة"],
  education_level_id: ["Education level", "المستوى التعليمي"],
  language_id: ["Language", "اللغة"],
  elementary: ["Elementary", "أولي"],
  working: ["Working proficiency", "مستوى مهني"],
  fluent: ["Fluent", "طليق"],
  language_reference_id: ["Language", "اللغة"],
  document_type_id: ["Document type", "نوع المستند"],
  certificate_document_id: ["Certificate", "الشهادة"],
  document_number_masked: ["Document number", "رقم الوثيقة"],
  health_declaration: ["Health declaration", "الإقرار الصحي"],
  has_disability: ["Disability declared", "إعاقة مُعلنة"],
  has_chronic_condition: ["Chronic condition declared", "حالة مزمنة مُعلنة"],
  payment: ["Payment details", "بيانات الدفع"],
  payment_method: ["Payment method", "طريقة الدفع"],
  bank_transfer: ["Bank transfer", "تحويل بنكي"],
  account_holder_name: ["Account holder", "صاحب الحساب"],
  bank_name: ["Bank name", "اسم المصرف"],
  iban_masked: ["IBAN", "رقم الآيبان"],
  iban_certificate_document_id: ["IBAN certificate", "شهادة الآيبان"],
  languages: ["Languages", "اللغات"],
  language: ["Language", "اللغة"],
  proficiency_level: ["Proficiency", "مستوى الإتقان"],
  fluent_native: ["Fluent or native", "طليق أو لغة أم"],
  advanced: ["Advanced", "متقدم"],
  educations: ["Education", "التعليم"],
  specialization: ["Specialization", "التخصص"],
  institution_name: ["Institution", "المؤسسة التعليمية"],
  completion_year: ["Year completed", "سنة الإكمال"],
  name_en: ["English name", "الاسم بالإنجليزية"],
  name_ar: ["Arabic name", "الاسم بالعربية"],
  nationality: ["Nationality", "الجنسية"],
  residence: ["Place of residence", "مكان الإقامة"],
  iban: ["IBAN", "رقم الآيبان"],
};
export const word = (key: string, ar: boolean) =>
  words[key]?.[Number(ar)] ??
  key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

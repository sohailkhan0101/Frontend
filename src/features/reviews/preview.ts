import nationalIdImage from "./samples/national-id.png";
import passportImage from "./samples/passport.png";
import ibanImage from "./samples/iban-certificate.png";
import { ApiError } from "../../api/client";
import {
  type AdminStore,
  type Review,
  type QueueItem,
  type Scope,
  type Status,
} from "./data";

const records = new Map<string, Review>();
const revisions = new Map<string, Review>();
const names = new Map<string, [string, string]>();
const docId = "f4b8a1d0-8c2e-4e12-91a7-6a3d5c9b2e44";
const passportDocId = "471143cd-9294-490d-ae92-b7749041d0c6";
function seed(
  id: string,
  scope: Scope,
  name: [string, string],
  status: Status,
) {
  const form = {
    id: "usher-availability",
    response_id: "preview-response",
    blueprint: {
      title_en: "Event availability",
      title_ar: "التوفر للفعاليات",
      questions: [
        {
          question_key: "weekends",
          text_en: "Are you available to work weekends?",
          text_ar: "هل أنت متاح للعمل في عطلة نهاية الأسبوع؟",
          options: [{ key: "yes", label_en: "Yes", label_ar: "نعم" }],
        },
      ],
    },
    answers: { weekends: ["yes"] },
  };
  const role = {
    name_en: "Event Usher",
    name_ar: "مرشد فعاليات",
    experience_years: 3,
  };
  const time = "2026-11-29T08:30:00Z";
  const r: Review = {
    id,
    worker_profile_id: "sample-worker-" + id,
    review_scope: scope,
    request_reason:
      scope === "profile" ? "initial_submission" : "additional_role",
    status,
    assigned_to_user_id: status === "under_review" ? "sample-reviewer" : null,
    submitted_at: time,
    row_version: 1,
    submission_id: id + "-submission",
    revision: 1,
    corrections: [],
    history: [
      {
        action_type: "submitted",
        actor_user_id: null,
        occurred_at: time,
        to_status: "pending_review",
        review_worker_submission_id: id + "-submission",
      },
    ],
    requires_resubmission: false,
    submitted_details:
      scope === "profile"
        ? {
            personal: {
              full_name_en: name[0],
              full_name_ar: name[1],
              date_of_birth: "1992-04-15",
              gender: id === "sample-profile-two" ? "female" : "male",
              nationality_country_id: "preview-eg",
              nationality_country: { name_en: "Egypt", name_ar: "مصر" },
              residence_country_id: "preview-sa",
              region_id: "preview-makkah",
              city_id: "preview-city-jeddah",
              height_cm: 174,
              weight_kg: 70,
            },
            contact: {
              email: "candidate@example.test",
              mobile_number: "+966 50 000 0123",
            },
            identity_document: {
              document_type: "national_id",
              document_number_masked: "••••••4821",
              document_id: docId,
            },
            health_declaration: {
              has_disability: false,
              has_chronic_condition: false,
            },
            educations: [
              {
                education_level: {
                  name_en: "Bachelor’s degree",
                  name_ar: "بكالوريوس",
                },
              },
            ],
            documents: [
              {
                id: "sample-credential",
                original_filename: "first-aid-certificate.txt",
                document_type: {
                  name_en: "First aid certificate",
                  name_ar: "شهادة إسعافات أولية",
                },
              },
            ],
            languages: [
              { language: "Arabic", proficiency_level: "fluent_native" },
              { language: "English", proficiency_level: "advanced" },
            ],
            payment: {
              payment_method: "bank_transfer",
              bank_name: "Al Rajhi Bank",
              account_holder_name: name[1],
              iban_masked: "SA•• •••• •••• •••• •••• 4821",
              iban_certificate_document_id: "sample-iban-certificate",
            },
            role,
            forms: [],
          }
        : { role, forms: [form] },
    changes: null,
  };
  records.set(id, r);
  names.set(id, name);
  revisions.set(r.submission_id, structuredClone(r));
  return r;
}
const ahmed = seed(
  "sample-profile",
  "profile",
  ["Ahmed Hasan", "أحمد حسن"],
  "pending_review",
);
const original = revisions.get(ahmed.submission_id)!;
original.status = "changes_requested";
original.row_version = 3;
original.assigned_to_user_id = "sample-reviewer";
original.requires_resubmission = true;
original.corrections = [
  { field_key: "personal.full_name_en", instruction: "This is required." },
  { field_key: "contact.email", instruction: "Not working." },
  {
    field_key: "identity_document.document_type",
    instruction: "Wrong uploaded",
  },
];
original.history.push(
  {
    ...original.history[0],
    action_type: "started",
    to_status: "under_review",
    actor_user_id: "sample-reviewer",
    occurred_at: "2026-11-29T15:11:13Z",
  },
  {
    ...original.history[0],
    action_type: "changes_requested",
    to_status: "changes_requested",
    actor_user_id: "sample-reviewer",
    occurred_at: "2026-11-29T15:12:44Z",
  },
);
const correctedName = "Ahmed Hassan";
const correctedEmail = "ahmed.hassan@example.test";
const details = ahmed.submitted_details!;
Object.assign(details.personal as object, { full_name_en: correctedName });
Object.assign(details.contact as object, { email: correctedEmail });
Object.assign(details.identity_document as object, {
  document_type: "passport",
  document_id: passportDocId,
});
names.set(ahmed.id, [correctedName, "أحمد حسن"]);
ahmed.submission_id = "sample-profile-resubmitted";
ahmed.revision = 2;
ahmed.row_version = 4;
ahmed.submitted_at = "2026-11-29T15:45:00Z";
ahmed.corrections = structuredClone(original.corrections);
ahmed.history = [
  ...structuredClone(original.history),
  {
    action_type: "resubmitted",
    actor_user_id: null,
    occurred_at: ahmed.submitted_at,
    to_status: "pending_review",
    review_worker_submission_id: ahmed.submission_id,
  },
];
ahmed.changes = [
  {
    path: ["personal", "full_name_en"],
    before: "Ahmed Hasan",
    after: correctedName,
  },
  {
    path: ["contact", "email"],
    before: "candidate@example.test",
    after: correctedEmail,
  },
  {
    path: ["identity_document", "document_type"],
    before: "national_id",
    after: "passport",
  },
  {
    path: ["identity_document", "document_id"],
    before: { original_filename: "national-id-sample.png" },
    after: { original_filename: "passport-sample.png" },
  },
];
seed("sample-profile-two", "profile", ["Reem Ali", "ريم علي"], "under_review");
seed("sample-role", "role", ["Maha Saleh", "مها صالح"], "pending_review");
const revised = records.get("sample-profile-two")!;
revised.history.push({
  ...revised.history[0],
  action_type: "resubmitted",
  review_worker_submission_id: "sample-revised",
});
revised.submission_id = "sample-revised";
revised.revision = 2;
revised.row_version = 3;
revised.changes = [{ path: ["role", "experience_years"], before: 2, after: 3 }];
const earlier = revisions.get("sample-profile-two-submission")!;
(
  earlier.submitted_details!.role as { experience_years: number }
).experience_years = 2;
export const previewReviews: AdminStore = {
  async queue({ scope, status, search, offset, limit }) {
    return [...records.values()]
      .filter(
        (r) =>
          r.review_scope === scope &&
          (!status || r.status === status) &&
          names
            .get(r.id)!
            .join(" ")
            .toLowerCase()
            .includes((search || "").toLowerCase()),
      )
      .slice(offset, offset + limit)
      .map(
        (r) =>
          ({
            ...r,
            full_name_en: names.get(r.id)![0],
            full_name_ar: names.get(r.id)![1],
          }) satisfies QueueItem,
      );
  },
  async read(id, view, submission) {
    const live = records.get(id);
    const r =
      submission && submission !== live?.submission_id
        ? revisions.get(submission)
        : live;
    if (!r || r.id !== id) throw new ApiError("missing", 404);
    return structuredClone({
      ...r,
      submitted_details: view === "changes" ? null : r.submitted_details,
      changes: view === "changes" ? r.changes : null,
    });
  },
  async decide(id, event, version, corrections) {
    const r = records.get(id)!;
    if (
      r.row_version !== version.row_version ||
      r.submission_id !== version.submission_id
    )
      throw new ApiError("stale", 409);
    r.status =
      event === "start"
        ? "under_review"
        : event === "approve"
          ? "approved"
          : "changes_requested";
    r.assigned_to_user_id = "sample-reviewer";
    r.row_version++;
    if (corrections) r.corrections = structuredClone(corrections);
    r.history.push({
      action_type: event === "start" ? "started" : r.status,
      to_status: r.status,
      actor_user_id: "sample-reviewer",
      occurred_at: new Date().toISOString(),
      review_worker_submission_id: r.submission_id,
    });
    return structuredClone(r);
  },
  async document(_reviewId, documentId) {
    if (documentId === "sample-credential")
      return new Blob(
        [
          "First aid certificate — fictional training record for the profile preview.",
        ],
        { type: "text/plain" },
      );
    const source =
      documentId === passportDocId
        ? passportImage
        : documentId === "sample-iban-certificate"
          ? ibanImage
          : nationalIdImage;
    const response = await fetch(source);
    if (!response.ok) throw new ApiError("missing", response.status);
    return response.blob();
  },
  async formFile() {
    return new Blob(["Sample questionnaire attachment."], {
      type: "text/plain",
    });
  },
};

// The worker preview follows Ahmed's profile and additional roles in this browser session.
const ownIds = new Set(["sample-profile"]);
export const previewWorker = {
  async mine(offset: number, limit: number) {
    return [...records.values()]
      .filter((r) => ownIds.has(r.id))
      .slice(offset, offset + limit)
      .map((r) => structuredClone(r));
  },
  async own(id: string) {
    if (!ownIds.has(id)) throw new ApiError("missing", 404);
    return structuredClone(records.get(id)!);
  },
  async notifications(offset: number, limit: number) {
    return [...records.values()]
      .filter((r) => ownIds.has(r.id))
      .flatMap((r) =>
        r.history
          .filter(
            (h) =>
              h.to_status === "approved" || h.to_status === "changes_requested",
          )
          .map((h, i) => ({
            id: r.id + i,
            review_id: r.id,
            title:
              h.to_status === "approved"
                ? "Review approved"
                : "Corrections requested",
            message: r.corrections.map((c) => c.instruction).join(" "),
            created_at: h.occurred_at,
          })),
      )
      .slice(offset, offset + limit);
  },
  async amend() {
    return;
  },
  submitRole(
    name: [string, string],
    experience: number | undefined,
    revision?: { id: string; row_version: number },
    formAnswers?: Record<string, unknown>,
  ) {
    const old = revision ? records.get(revision.id) : undefined;
    if (revision && old?.row_version !== revision.row_version)
      throw new ApiError("stale", 409);
    const id =
      old?.status === "changes_requested" ? old.id : crypto.randomUUID();
    if (!records.has(id)) {
      seed(id, "role", ["Ahmed Hasan", "أحمد حسن"], "pending_review");
      ownIds.add(id);
    }
    const r = records.get(id)!;
    const previous = structuredClone(r);
    if (id === old?.id) {
      revisions.set(r.submission_id, previous);
      r.history.push({
        action_type: "resubmitted",
        actor_user_id: null,
        to_status: "pending_review",
        occurred_at: new Date().toISOString(),
        review_worker_submission_id: (r.submission_id = crypto.randomUUID()),
      });
      r.revision++;
      r.row_version++;
    }
    r.status = "pending_review";
    r.assigned_to_user_id = null;
    r.submitted_at = new Date().toISOString();
    r.submitted_details!.role = {
      name_en: name[0],
      name_ar: name[1],
      experience_years: experience ?? null,
    };
    if (formAnswers)
      Object.assign((r.submitted_details!.forms as { answers: unknown }[])[0], {
        answers: formAnswers,
      });
    return { id };
  },
};

import {demoApplicants,demoCapacity,demoRosterJobs,syncPreviewSelection} from "./previewOperations";
import type { AxiosRequestConfig } from "axios";
import { ApiError } from "../api/client";
import {
  activeStages,
  applicant,
  type Applicant,
} from "../features/applications/data";
import {
  responseSchema,
  type RoleResponse,
} from "../features/reviews/workerRole";
import { answered, evaluate } from "../features/admin/forms/rules";
import { discoverySamples, previewRoles } from "./previewDiscovery";
import seed from "./fixtures/hiring.json";

const worker = seed.find_candidates[0],
  night = seed.applicant_queue[0].job_opportunity_id;
const key = "matloob.preview.hiring.v1";
type Period = {
  occurrence_id: string | null;
  starts_at: string;
  ends_at: string;
};
type Offer = {
  id: string;
  allocation_revision: number;
  status: string;
  contact_method: string;
  requested_at: string;
  responded_at: string | null;
  terms_snapshot: {
    currency_code: string;
    pay_amount: string;
    pay_basis: string;
    timezone: string;
    periods: Period[];
  };
};
type Transition = {
  from_status: string | null;
  to_status: string;
  reason?: string;
  changed_at: string;
};
type Invite = Omit<(typeof seed.inbox)[number], "responded_at"> & {
  responded_at: string | null;
};
type Store = {
  apps: Applicant[];
  invites: Invite[];
  forms: Record<string, RoleResponse[]>;
  offers: Record<string, Offer[]>;
  history: Record<string, Transition[]>;
};
function initial(): Store {
  const apps = seed.applicant_queue.slice(1).map((a) => applicant.parse(a));
  apps.push(applicant.parse({ ...seed.single_offer, status: "submitted" }));
  apps[1] = { ...apps[1], profile_approved: false };
  for (const a of seed.my_applications.filter(
    (x) => x.status === "not_selected",
  ))
    apps.push(applicant.parse({ ...seed.single_offer, ...a }));
  return {
    apps,
    invites: [
      ...structuredClone(seed.inbox),
      {
        ...seed.inbox[0],
        id: "preview-omar-invite",
        worker_profile_id: seed.find_candidates[1].worker_profile_id,
        status: "declined",
        responded_at: "2026-11-30T09:00:00Z",
        row_version: 2,
      },
    ],
    forms: {},
    offers: {},
    history: {},
  };
}
function fail(message: string, status = 409): never {
  throw new ApiError("preview_hiring", status, 0, {}, undefined, message);
}
function read(): Store {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : initial();
}
function save<T>(db: Store, result: T) {
  localStorage.setItem(key, JSON.stringify(db));
  return result;
}
function version(expected: number, actual: unknown) {
  if (expected !== Number(actual))
    fail("This record changed. Review its latest version.");
}
function capacity(db: Store, job: string, except?: string) {
  const roster=demoCapacity(job,except);if(roster)return roster;
  const shape = job === night ? seed.staffing_before : seed.single_capacity;
  const counts = { pending: 0, assigned: 0, workers: 0 };
  const occurrences = shape.occurrences.map((o) => ({
    ...o,
    pending_count: 0,
    assigned_count: 0,
  }));
  for (const a of db.apps.filter(
    (a) => a.job_opportunity_id === job && a.id !== except,
  )) {
    const offer = db.offers[a.id]?.[0];
    if (
      !offer ||
      !["pending", "accepted"].includes(offer.status) ||
      !["selected", "awaiting_confirmation"].includes(a.status)
    )
      continue;
    const assigned = a.status === "selected";
    const periods = offer.terms_snapshot.periods;
    counts[assigned ? "assigned" : "pending"] += periods.length;
    if (assigned) counts.workers++;
    for (const p of periods) {
      const o = occurrences.find(
        (v) => v.job_shift_occurrence_id === p.occurrence_id,
      );
      if (o) o[assigned ? "assigned_count" : "pending_count"]++;
    }
  }
  return {
    ...shape,
    assigned_slots: counts.assigned,
    pending_slots: counts.pending,
    distinct_assigned_workers: counts.workers,
    available_slots: shape.required_slots - counts.pending - counts.assigned,
    occurrences: occurrences.map((o) => ({
      ...o,
      available_count:
        o.headcount_required - o.pending_count - o.assigned_count,
    })),
  };
}
export function previewHiring({
  url = "",
  method = "GET",
  data = {},
  params = {},
}: AxiosRequestConfig) {
  const [, scope, a, b, c, d] = url.split("/"),
    verb = method.toUpperCase();
  if (
    !/^\/(?:workers\/me\/(?:applications|invitations|forms\/job)|admin\/(?:applications|jobs\/[^/]+\/(?:staffing|applications|invitation-candidates|invitations))|jobs\/[^/]+\/(?:applications|application-eligibility))(?:\/|$)/.test(
      url,
    )
  )
    return undefined;
  const db = read(),
    now = new Date().toISOString(),
    mine = db.apps.filter(
      (v) => v.worker_profile_id === worker.worker_profile_id,
    );
  if(scope==="admin" && (demoRosterJobs.some(j=>j.job_id===b) || a==="applications" && b!=="options")){
    for(const summary of demoApplicants()){
      const existing=db.apps.find(app=>app.id===summary.id);
      if(!existing)db.apps.push(applicant.parse(summary));
      else if(summary.row_version>existing.row_version)Object.assign(existing,summary);
    }
  }
  function page<T>(rows: T[]) {
    const n = Number(params.page || 1),
      size = Number(params.page_size || 10);
    return {
      items: rows.slice((n - 1) * size, n * size),
      pagination: {
        total_items: rows.length,
        total_pages: Math.ceil(rows.length / size),
        has_next: n * size < rows.length,
      },
    };
  }
  function transition(app: Applicant, to: string) {
    const from = app.status;
    app.status = to;
    app.row_version++;
    (db.history[app.id] ??= []).push({
      from_status: from,
      to_status: to,
      reason: data.reason,
      changed_at: now,
    });
    syncPreviewSelection(app,db.offers[app.id]?.[0]);
    return save(db, app);
  }
  if (scope === "jobs") {
    const job = discoverySamples.find((j) => j.id === a);
    if (!job) return undefined;
    const app = mine.find((v) => v.job_opportunity_id === a);
    const allowed = previewRoles.some((r) => r.browse_role_id === job.role.id);
    const can_apply = !app && allowed && job.applications_are_open;
    if (b === "application-eligibility")
      return {
        can_apply,
        application_id: app?.id ?? (db.forms[a] ? "draft-" + a : null),
        taxonomy_role_id: job.role.id,
        code: app
          ? "already_applied"
          : !allowed
            ? "job_role_required"
            : !job.applications_are_open
              ? "applications_closed"
              : "eligible",
        message: "",
      };
    if (verb === "POST") {
      if (app) return app;
      if (!can_apply) fail("Applications are unavailable.");
      for (const f of db.forms[a] ??
        (a === night
          ? seed.open_job.map((v) => responseSchema.parse(v))
          : [])) {
        if (f.is_required === false && !Object.values(f.answers).some(answered))
          continue;
        const { visible, feedback } = evaluate(f.blueprint, f.answers);
        for (const q of visible)
          if (q.is_required && !answered(f.answers[q.question_key]))
            fail(q.text_en, 422);
        if (feedback.some((r) => r.is_strict))
          fail(feedback[0].failure_message_en, 422);
      }
      const submitted = applicant.parse({
        ...seed.applicant_queue[0],
        ...worker,
        id: crypto.randomUUID(),
        job_opportunity_id: a,
        title_en: job.title_en,
        title_ar: job.title_ar,
        role_name_en: job.role.name_en,
        role_name_ar: job.role.name_ar,
        submitted_at: now,
        profile_approved: true,
        profile_review_request_id: null,
      });
      db.apps.unshift(submitted);
      return transition(submitted, "submitted");
    }
  }
  if (scope === "workers" && a === "me") {
    if (b === "forms") {
      const job = d;
      const submitted = mine.find((x) => x.job_opportunity_id === job);
      if (submitted) fail("This application has been submitted.");
      const responses = (db.forms[job] ??=
        job === night ? seed.open_job.map((v) => responseSchema.parse(v)) : []);
      const token = url.split("/")[6];
      if (token === "open") return save(db, responses);
      const f = responses.find((r) => r.response_id === token);
      if (!f) fail("Form unavailable.", 404);
      version(
        f.row_version,
        data instanceof FormData ? data.get("row_version") : data.row_version,
      );
      if (data instanceof FormData) {
        const file = data.get("file"),
          id = crypto.randomUUID(),
          question = url.split("/")[8];
        if (!(file instanceof File)) fail("Missing file.", 422);
        f.files[id] = { original_filename: file.name };
        f.answers[question] = [id];
      } else Object.assign(f.answers, data.answers);
      const visible = new Set(
        evaluate(f.blueprint, f.answers).visible.map((q) => q.question_key),
      );
      for (const k of Object.keys(f.answers))
        if (!visible.has(k)) delete f.answers[k];
      f.row_version++;
      return save(db, f);
    }
    if (b === "invitations") {
      const rows = db.invites.filter(
        (i) => i.worker_profile_id === worker.worker_profile_id,
      );
      if (!c) return page(rows);
      const i = rows.find((v) => v.id === c);
      if (!i) fail("Invitation unavailable.", 404);
      version(i.row_version, data.row_version);
      if (i.status !== "pending")
        fail("This invitation has already been answered.");
      i.status = data.status;
      i.row_version++;
      i.responded_at = now;
      return save(db, i);
    }
    if (!c) return page(mine);
    const app = mine.find((row) => row.id === c);
    if (!app) fail("Application unavailable.", 404);
    if (d === "withdraw") {
      version(app.row_version, data.row_version);
      if (!activeStages.includes(app.status)) fail("This decision is final.");
      return transition(app, "withdrawn");
    }
    return {
      ...app,
      timezone: "Asia/Riyadh",
      selected_periods:
        app.status === "selected"
          ? (db.offers[app.id]?.[0]?.terms_snapshot.periods ?? []).map((p) => {
              const o = seed.staffing_before.occurrences.find(
                (o) => o.job_shift_occurrence_id === p.occurrence_id,
              );
              return {
                ...p,
                shift_name_en: o?.shift_name_en ?? null,
                shift_name_ar: o?.shift_name_ar ?? null,
              };
            })
          : [],
    };
  }
  if (a === "jobs") {
    if (c === "staffing") return capacity(db, b);
    if (c === "applications")
      return page(
        db.apps.filter(
          (r) =>
            r.job_opportunity_id === b &&
            (!params.status || params.status === r.status) &&
            (params.approvals_current === undefined ||
              params.approvals_current ===
                (r.profile_approved && r.role_approved)),
        ),
      );
    if (c === "invitation-candidates")
      return page(
        seed.find_candidates.filter(
          (r, i) =>
            [r.full_name_en, r.full_name_ar].some((s) =>
              s.toLowerCase().includes((params.search || "").toLowerCase()),
            ) &&
            (!params.city_ids?.length ||
              params.city_ids.includes(
                "00000000-0000-4000-a000-" +
                  String(300 + (i === 1 ? 1 : 0)).padStart(12, "0"),
              )) &&
            (!params.time_periods?.length ||
              params.time_periods.includes(i === 1 ? "morning" : "night")),
        ),
      );
    if (c === "invitations") {
      const rows = db.invites.filter((r) => r.job_opportunity_id === b);
      if (verb === "GET")
        return page(
          rows.map((i) => ({
            ...i,
            ...seed.find_candidates.find(
              (w) => w.worker_profile_id === i.worker_profile_id,
            ),
          })),
        );
      if (
        rows.some(
          (r) =>
            r.worker_profile_id === data.worker_profile_id &&
            r.status === "pending",
        )
      )
        fail("An invitation is already pending.");
      const job = discoverySamples.find((j) => j.id === b);
      const i = {
        ...seed.inbox[0],
        title_en: job?.title_en ?? "",
        title_ar: job?.title_ar ?? "",
        id: crypto.randomUUID(),
        job_opportunity_id: b,
        worker_profile_id: data.worker_profile_id,
        invited_at: now,
        responded_at: null,
        status: "pending",
        row_version: 1,
      };
      db.invites.unshift(i);
      return save(db, i);
    }
  }
  if (b === "options") return seed.workflow_options;
  const app = db.apps.find((v) => v.id === b);
  if (!app) fail("Applicant unavailable.", 404);
  const offers = (db.offers[b] ??= []),
    latest = offers[0];
  if (verb === "GET") {
    if (!c) return app;
    if (c === "confirmations") return offers;
    if (c === "history") return db.history[b] ?? [];
    if (c === "contact")
      return { email: "crew@example.test", phone_e164: null };
    if (c === "forms")
      return db.forms[app.job_opportunity_id] &&
        app.worker_profile_id === worker.worker_profile_id
        ? db.forms[app.job_opportunity_id]
        : app.job_opportunity_id === night
          ? seed.submitted_questionnaire
          : [];
  }
  version(app.row_version, data.row_version);
  if (!activeStages.includes(app.status)) fail("This decision is final.");
  if (c === "review") {
    app.internal_notes = data.internal_notes ?? app.internal_notes;
    app.reserve_priority =
      data.status === "reserve" ? data.reserve_priority : null;
    if (latest && app.status === "awaiting_confirmation")
      latest.status = "cancelled";
    return transition(app, data.status);
  }
  if (c === "proposals") {
    const s = capacity(db, app.job_opportunity_id, b),
      ids: string[] = data.occurrence_ids ?? [];
    const chosen = s.occurrences.filter((o) =>
      ids.includes(o.job_shift_occurrence_id),
    );
    if (
      (s.occurrences.length &&
        (!chosen.length ||
          chosen.length !== ids.length ||
          chosen.some((o) => !o.available_count))) ||
      (!s.occurrences.length && !s.available_slots)
    )
      fail("The selected places are unavailable.");
    const terms = {
      currency_code: "SAR",
      timezone: s.timezone,
      pay_amount:
        data.pay_amount ?? (s.occurrences.length ? "550.00" : "100.00"),
      pay_basis:
        data.pay_basis ?? (s.occurrences.length ? "per_shift" : "per_hour"),
      periods: chosen.length
        ? chosen.map((o) => ({
            occurrence_id: o.job_shift_occurrence_id,
            starts_at: o.starts_at,
            ends_at: o.ends_at,
          }))
        : [
            {
              occurrence_id: null,
              starts_at: "2027-01-20T07:00:00+03:00",
              ends_at: "2027-01-20T12:00:00+03:00",
            },
          ],
    };
    const committed = db.apps
      .filter(
        (a) =>
          a.id !== app.id &&
          a.worker_profile_id === app.worker_profile_id &&
          ["selected", "awaiting_confirmation"].includes(a.status),
      )
      .flatMap((a) => db.offers[a.id]?.[0]?.terms_snapshot.periods ?? []);
    if (
      terms.periods.some((p) =>
        committed.some(
          (other) =>
            Date.parse(p.starts_at) < Date.parse(other.ends_at) &&
            Date.parse(other.starts_at) < Date.parse(p.ends_at),
        ),
      )
    )
      fail("This worker has another commitment during those dates.");
    offers.unshift({
      id: crypto.randomUUID(),
      allocation_revision: offers.length + 1,
      status: "pending",
      contact_method: data.contact_method,
      terms_snapshot: terms,
      requested_at: now,
      responded_at: null,
    });
    return transition(app, "awaiting_confirmation");
  }
  if (c === "confirmation") {
    if (
      !latest ||
      latest.status !== "pending" ||
      app.status !== "awaiting_confirmation"
    )
      fail("Review the latest offer.");
    latest.status = data.status;
    latest.responded_at = now;
    return transition(
      app,
      data.status === "accepted" ? "awaiting_confirmation" : "under_review",
    );
  }
  if (c === "select") {
    if (
      !app.profile_approved ||
      !app.role_approved ||
      app.status !== "awaiting_confirmation" ||
      latest?.status !== "accepted"
    )
      fail("Current approvals and accepted terms are required.");
    const ids = latest.terms_snapshot.periods.flatMap((p) =>
      p.occurrence_id ? [p.occurrence_id] : [],
    );
    if (
      JSON.stringify(ids.sort()) !==
      JSON.stringify([...(data.occurrence_ids ?? [])].sort())
    )
      fail("The selected dates must match the accepted offer.");
    return transition(app, "selected");
  }
  return undefined;
}

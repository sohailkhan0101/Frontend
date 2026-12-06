import type { AxiosRequestConfig } from "axios";
import { ApiError } from "../api/client";
import { impact, type Job, type Member } from "../features/assignments/data";
import seed from "./fixtures/operations.json";
type Offer = Omit<typeof seed.initialOffer, "responded_at"> & {
  responded_at: string | null;
};
type History = {
  assignment_shift_id: string | null;
  occurrence_id: string | null;
  shift_name_en?: string | null;
  shift_name_ar?: string | null;
  changed_by_email: string;
  from_status: string | null;
  to_status: string;
  changed_at: string;
  reason: string | null;
};
type ApplicationState = { status: string; row_version: number };
type Store = {
  released: Record<string, ApplicationState>;
  events: { event_id: string; jobs: Job[] }[];
  history: Record<string, History[]>;
  offers: Record<string, Offer[]>;
  updates: (typeof seed.notice & { title_ar?: string; message_ar?: string })[];
};
const key = "matloob.preview.operations.v2";
const worker = seed.booking.assignment_id;
function read(): Store {
  const value = localStorage.getItem(key);
  return value
    ? JSON.parse(value)
    : structuredClone({
        released: {},
        events: [seed.roster, seed.provisional],
        history: { [worker]: seed.initialHistory },
        offers: { [seed.booking.application_id]: [seed.initialOffer] },
        updates: [seed.notice],
      });
}
function fail(): never {
  throw new ApiError(
    "conflict",
    409,
    0,
    {},
    undefined,
    "The roster changed. Review the current dates and bookings.",
  );
}
function recalculate(job: Job) {
  for (const o of job.occurrences) {
    const rows = job.workers.filter(
      (w) => w.occurrence_id === o.job_shift_occurrence_id,
    );
    o.assigned_count = rows.filter((w) => w.status === "assigned").length;
    o.pending_count = rows.filter(
      (w) => w.status === "pending_confirmation",
    ).length;
    o.available_count =
      o.status === "cancelled"
        ? 0
        : o.headcount_required - o.assigned_count - o.pending_count;
  }
  job.assigned_slots = job.workers.filter(
    (w) => w.status === "assigned",
  ).length;
  job.pending_slots = job.workers.length - job.assigned_slots;
  job.available_slots = job.occurrences.reduce(
    (n, o) => n + (o.available_count || 0),
    0,
  );
}
export function previewOperations({
  url = "",
  method = "GET",
  params = {},
  data = {},
}: AxiosRequestConfig) {
  if (
    !/^\/workers\/me\/assignments(?:\/updates)?$|^\/admin\/(?:events$|events\/[^/]+\/roster$|assignments\/|jobs\/[^/]+\/staffing\/(?:occurrences\/[^/]+\/)?cancel$|applications\/[^/]+\/confirmations$)/.test(
      url,
    )
  )
    return undefined;
  const db = read(),
    jobs = db.events.flatMap((e) => e.jobs),
    verb = method.toUpperCase(),
    parts = url.split("/"),
    now = new Date().toISOString();
  function page<T>(rows: T[]) {
    const p = Number(params.page) || 1,
      size = Number(params.page_size) || 10;
    return {
      items: rows.slice((p - 1) * size, p * size),
      pagination: {
        total_items: rows.length,
        total_pages: Math.ceil(rows.length / size),
        has_next: p * size < rows.length,
      },
    };
  }
  function save<T>(result: T) {
    localStorage.setItem(key, JSON.stringify(db));
    return result;
  }
  const periods = (j: Job, ids: (string | null | undefined)[]) =>
    j.occurrences
      .filter((o) => ids.includes(o.job_shift_occurrence_id))
      .map((o) => ({
        occurrence_id: o.job_shift_occurrence_id,
        starts_at: o.starts_at,
        ends_at: o.ends_at,
        shift_name_en: o.shift_name_en,
        shift_name_ar: o.shift_name_ar,
      }));
  function log(j: Job, w: Member, to: string, reason?: string) {
    const o = j.occurrences.find(
      (o) => o.job_shift_occurrence_id === w.occurrence_id,
    );
    (db.history[w.assignment_id] ??= []).push({
      assignment_shift_id: w.occurrence_id ?? null,
      occurrence_id: w.occurrence_id ?? null,
      shift_name_en: o?.shift_name_en,
      shift_name_ar: o?.shift_name_ar,
      changed_by_email: "operations@example.test",
      from_status: w.status,
      to_status: to,
      changed_at: now,
      reason: reason || null,
    });
  }
  function notify(j: Job, id: string, title: string, removed: Member[] = []) {
    if (id !== worker) return;
    const active = periods(
      j,
      j.workers
        .filter((w) => w.assignment_id === id)
        .map((w) => w.occurrence_id),
    );
    function message(ar: boolean) {
      const names = (items: ReturnType<typeof periods>) =>
        items.map((p) =>
          [
            ar ? p.shift_name_ar : p.shift_name_en,
            p.starts_at + " – " + p.ends_at,
          ].join(" · "),
        );
      return [
        ar ? j.title_ar : j.title_en,
        j.timezone,
        ...names(
          periods(
            j,
            removed.map((w) => w.occurrence_id),
          ),
        ),
        ...(active.length
          ? [ar ? "التواريخ المؤكدة" : "Confirmed dates", ...names(active)]
          : []),
      ].join("\n");
    }
    db.updates.unshift({
      id: crypto.randomUUID(),
      assignment_id: id,
      title,
      title_ar:
        title === "Assignment updated" ? "تم تعديل التكليف" : "إلغاء الحجز",
      message: message(false),
      message_ar: message(true),
      created_at: now,
    });
  }
  function remove(j: Job, w: Member, occ?: string, reason?: string) {
    const rows = j.workers.filter((m) => m.assignment_id === w.assignment_id);
    for (const m of rows) {
      m.row_version++;
      if (
        !occ ||
        m.occurrence_id === occ ||
        m.status === "pending_confirmation"
      ) {
        log(j, m, "cancelled", reason);
        j.workers = j.workers.filter((x) => x !== m);
      }
    }
    for (const offer of db.offers[w.application_id] || [])
      if (offer.status === "pending") offer.status = "cancelled";
    if (!j.workers.some((m) => m.assignment_id === w.assignment_id)) {
      db.released[w.application_id] = {
        status:
          w.status === "pending_confirmation" ? "under_review" : "cancelled",
        row_version: w.row_version,
      };
    }
    recalculate(j);
    notify(
      j,
      w.assignment_id,
      "Booking cancellation",
      rows.filter((m) => !j.workers.includes(m)),
    );
  }
  if (url === "/admin/events") {
    const events = db.events.map((e, i) => ({
      id: e.event_id,
      name_en: i
        ? "Riyadh Expo · provisional crew"
        : seed.booking.event_name_en,
      name_ar: i ? "معرض الرياض · الطاقم المؤقت" : seed.booking.event_name_ar,
    }));
    return page(
      events.filter((e) =>
        (e.name_en + e.name_ar)
          .toLowerCase()
          .includes(String(params.search || "").toLowerCase()),
      ),
    );
  }
  if (url.endsWith("/roster")) {
    const e = db.events.find((e) => e.event_id === parts[3]);
    return {
      event_id: parts[3],
      jobs: e?.jobs || [],
      distinct_assigned_workers: new Set(
        e?.jobs.flatMap((j) =>
          j.workers
            .filter((w) => w.status === "assigned")
            .map((w) => w.worker_profile_id),
        ),
      ).size,
    };
  }
  if (url.endsWith("/updates"))
    return page(
      db.updates.map((n) =>
        typeof document !== "undefined" &&
        document.documentElement.lang === "ar"
          ? {
              ...n,
              title: n.title_ar ?? "تم تأكيد التكليف",
              message:
                n.message_ar ??
                seed.booking.title_ar +
                  " · " +
                  seed.booking.venue_name_ar +
                  " · " +
                  seed.booking.periods
                    .map((p) => p.starts_at + " – " + p.ends_at)
                    .join("، "),
            }
          : n,
      ),
    );
  if (url === "/workers/me/assignments") {
    const j = jobs[0],
      dates = periods(
        j,
        j.workers
          .filter((w) => w.assignment_id === worker && w.status === "assigned")
          .map((w) => w.occurrence_id),
      );
    return page(
      dates.length &&
        (!params.upcoming ||
          dates.some(
            (p) => Date.parse(p.ends_at) > Date.parse(seed.notice.created_at),
          ))
        ? [{ ...seed.booking, periods: dates }]
        : [],
    );
  }
  if (url.endsWith("/confirmations")) return db.offers[parts[3]];
  if (url.endsWith("/history")) return db.history[parts[3]] || [];
  if (parts[2] === "jobs" && verb === "POST") {
    const j = jobs.find((j) => j.job_id === parts[3]);
    if (!j) fail();
    const occ = parts[5] === "occurrences" ? parts[6] : undefined,
      targets = impact(j, occ);
    if (
      j.row_version !== data.row_version ||
      JSON.stringify(targets) !== JSON.stringify(data.affected) ||
      !data.reason?.trim()
    )
      fail();
    for (const a of targets)
      remove(
        j,
        j.workers.find((w) => w.assignment_id === a.assignment_id)!,
        occ,
        data.reason,
      );
    for (const o of j.occurrences)
      if (!occ || o.job_shift_occurrence_id === occ) o.status = "cancelled";
    if (!occ) j.publication_status = "cancelled";
    j.row_version++;
    recalculate(j);
    return save(null);
  }
  const j = jobs.find((j) =>
      j.workers.some((w) => w.assignment_id === parts[3]),
    ),
    m = j?.workers.find((w) => w.assignment_id === parts[3]);
  if (!j || !m || m.row_version !== data.row_version) fail();
  const members = j.workers.filter((w) => w.assignment_id === m.assignment_id);
  const offers = (db.offers[m.application_id] ??= []);
  if (parts[4] === "release" && verb === "POST") {
    if (!data.reason?.trim()) fail();
    remove(j, m, data.occurrence_id, data.reason);
    return save({
      assignment_id: m.assignment_id,
      status: j.workers.some((w) => w.assignment_id === m.assignment_id)
        ? "assigned"
        : "cancelled",
      row_version: m.row_version,
    });
  }
  if (parts[4] === "revisions" && verb === "POST") {
    const desired = periods(j, data.occurrence_ids);
    if (
      !desired.length ||
      desired.length !== data.occurrence_ids.length ||
      m.status !== "assigned"
    )
      fail();
    for (const o of offers) if (o.status === "pending") o.status = "superseded";
    const last =
      offers.find((o) => o.status === "accepted") || seed.initialOffer;
    const id = crypto.randomUUID();
    offers.unshift({
      id,
      status: "pending",
      requested_at: now,
      responded_at: null,
      allocation_revision: (offers[0]?.allocation_revision || 0) + 1,
      contact_method: data.contact_method,
      terms_snapshot: {
        ...last.terms_snapshot,
        pay_amount: data.pay_amount || last.terms_snapshot.pay_amount,
        pay_basis: data.pay_basis || last.terms_snapshot.pay_basis,
        periods: desired,
      },
    });
    members.forEach((w) => w.row_version++);
    return save({ confirmation_id: id, row_version: m.row_version });
  }
  const offer = offers.find((o) => o.id === parts[5] && o.status === "pending");
  if (!offer || verb !== "PATCH") fail();
  const version = m.row_version + 1;
  if (data.status === "accepted") {
    const wanted = offer.terms_snapshot.periods;
    for (const p of wanted) {
      const o = j.occurrences.find(
        (o) => o.job_shift_occurrence_id === p.occurrence_id,
      );
      if (
        !o ||
        o.status === "cancelled" ||
        o.starts_at !== p.starts_at ||
        o.ends_at !== p.ends_at ||
        (!o.available_count &&
          !members.some((w) => w.occurrence_id === p.occurrence_id)) ||
        m.role_needs_review ||
        m.profile_needs_review
      )
        fail();
    }
    j.workers = j.workers.filter((w) => w.assignment_id !== m.assignment_id);
    for (const w of members)
      if (!wanted.some((p) => p.occurrence_id === w.occurrence_id))
        log(j, w, "cancelled", data.reason);
    for (const p of wanted) {
      const w = { ...m, row_version: version, occurrence_id: p.occurrence_id };
      j.workers.push(w);
      if (!members.some((v) => v.occurrence_id === w.occurrence_id))
        log(j, w, "assigned", data.reason);
    }
    recalculate(j);
    const released = members.filter(
      (m) => !wanted.some((p) => m.occurrence_id === p.occurrence_id),
    );
    if (released.length)
      notify(j, m.assignment_id, "Booking cancellation", released);
    notify(j, m.assignment_id, "Assignment updated");
  } else if (data.status === "declined")
    members.forEach((w) => (w.row_version = version));
  else fail();
  offer.status = data.status;
  offer.responded_at = now;
  return save({
    assignment_id: m.assignment_id,
    status: "assigned",
    row_version: version,
  });
}

// Share the two Operations demo jobs with the existing applicant selection workspace.
export const demoRosterJobs = [seed.roster.jobs[0], seed.provisional.jobs[0]];
export function demoApplicants() {
  const db = read();
  return demoRosterJobs.flatMap((initial, index) => {
    const j = db.events
      .flatMap((e) => e.jobs)
      .find((j) => j.job_id === initial.job_id)!;
    const reserve = {
      ...initial.workers[0],
      application_id: "operations-reserve-" + index,
      worker_profile_id: "operations-worker-" + index,
      full_name_en: "Reem Hassan",
      full_name_ar: "ريم حسن",
      row_version: 1,
    };
    return [
      ...new Map(
        [...initial.workers, reserve].map((w) => [w.application_id, w]),
      ).values(),
    ].map((w) => {
      const live = j.workers.find((m) => m.application_id === w.application_id);
      return {
        id: w.application_id,
        worker_profile_id: w.worker_profile_id,
        full_name_en: w.full_name_en,
        full_name_ar: w.full_name_ar,
        job_opportunity_id: j.job_id,
        title_en: j.title_en,
        title_ar: j.title_ar,
        role_name_en: seed.booking.role_name_en,
        role_name_ar: seed.booking.role_name_ar,
        profile_approved: !w.profile_needs_review,
        role_approved: !w.role_needs_review,
        submitted_at: seed.notice.created_at,
        ...(live
          ? {
              row_version: live.row_version,
              status:
                live.status === "assigned"
                  ? "selected"
                  : "awaiting_confirmation",
            }
          : (db.released[w.application_id] ?? {
              row_version: 1,
              status: "reserve",
            })),
      };
    });
  });
}
export function demoCapacity(id: string, except?: string) {
  if (!demoRosterJobs.some((j) => j.job_id === id)) return;
  const j = read()
    .events.flatMap((e) => e.jobs)
    .find((j) => j.job_id === id)!;
  j.workers = j.workers.filter((w) => w.application_id !== except);
  recalculate(j);
  return {
    ...j,
    required_slots: j.required_slots ?? 0,
    available_slots: j.available_slots ?? 0,
    distinct_assigned_workers: new Set(
      j.workers
        .filter((w) => w.status === "assigned")
        .map((w) => w.worker_profile_id),
    ).size,
    occurrences: j.occurrences.map((o) => ({
      ...o,
      shift_name_en: o.shift_name_en ?? "",
      shift_name_ar: o.shift_name_ar ?? "",
      available_count: o.available_count ?? 0,
      coverage_label: "",
    })),
  };
}
export function syncPreviewSelection(
  app: {
    id: string;
    job_opportunity_id: string;
    worker_profile_id: string;
    row_version: number;
    status: string;
    full_name_en?: string | null;
    full_name_ar?: string | null;
    profile_approved: boolean;
    role_approved: boolean;
  },
  offer?: {
    status: string;
    terms_snapshot: { periods: { occurrence_id: string | null }[] };
  },
) {
  if (!demoRosterJobs.some((j) => j.job_id === app.job_opportunity_id)) return;
  const db = read(),
    j = db.events
      .flatMap((e) => e.jobs)
      .find((j) => j.job_id === app.job_opportunity_id)!;
  const previous = j.workers.find((w) => w.application_id === app.id);
  j.workers = j.workers.filter((w) => w.application_id !== app.id);
  if (offer && ["awaiting_confirmation", "selected"].includes(app.status)) {
    const assignment_id = previous?.assignment_id ?? crypto.randomUUID();
    for (const p of offer.terms_snapshot.periods)
      j.workers.push({
        assignment_id,
        application_id: app.id,
        worker_profile_id: app.worker_profile_id,
        full_name_en: app.full_name_en,
        full_name_ar: app.full_name_ar,
        row_version: app.row_version,
        status: app.status === "selected" ? "assigned" : "pending_confirmation",
        occurrence_id: p.occurrence_id,
        profile_needs_review: !app.profile_approved,
        role_needs_review: !app.role_approved,
      });
  }
  db.released[app.id] = { row_version: app.row_version, status: app.status };
  recalculate(j);
  localStorage.setItem(key, JSON.stringify(db));
}

export function assessmentContext(assignment: string) {
  for (const event of read().events)
    for (const job of event.jobs) {
      const members = job.workers.filter(
        (w) => w.assignment_id === assignment && w.status === "assigned",
      );
      if (!members.length) continue;
      const periods =
        job.schedule_mode === "shift_based"
          ? job.occurrences
              .filter(
                (o) =>
                  o.status !== "cancelled" &&
                  members.some(
                    (w) => w.occurrence_id === o.job_shift_occurrence_id,
                  ),
              )
              .map(({ starts_at, ends_at }) => ({ starts_at, ends_at }))
          : job.work_starts_at && job.work_ends_at
            ? [{ starts_at: job.work_starts_at, ends_at: job.work_ends_at }]
            : [];
      return {
        worker_profile_id: members[0].worker_profile_id,
        title_en: job.title_en,
        title_ar: job.title_ar,
        periods,
      };
    }
}

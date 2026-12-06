import type { AxiosRequestConfig } from "axios";
import { z } from "zod";
import * as C from "../features/governance/contracts";
import seed from "./fixtures/governance.json";
import { ApiError } from "../api/client";
import { exportSheets } from "./previewLedgerExport";
const schema = z.object({
  notices: C.Notice.array(),
  editions: C.PolicyContent.array(),
  history: C.HistoryEntry.array(),
  purposes: C.Choice.array(),
  cases: C.AdminDetail.array(),
  rules: C.Rule.array(),
  holds: C.Hold.array(),
});
const key = "matloob.preview.governance.v1";
const closed = ["rejected", "completed", "partially_completed", "cancelled"];
function fail(status: number, msg: string): never {
  throw new ApiError("preview_error", status, 0, {}, undefined, msg);
}
export function previewGovernance({
  url = "",
  method = "get",
  params = {},
  data = {},
}: AxiosRequestConfig) {
  if (
    !/^\/(admin\/(reports\/operations|polic|consent-purposes|privacy-requests|retention)|policies|workers\/me\/(notifications|polic|consent-purposes|privacy-requests))/.test(
      url,
    )
  )
    return;
  const saved = localStorage.getItem(key),
    db = schema.parse(saved ? JSON.parse(saved) : seed),
    parts = url.split("/"),
    last = parts.at(-1)!,
    get = method.toLowerCase() === "get",
    now = new Date().toISOString(),
    uid = () => crypto.randomUUID(),
    actor = seed.staff[0],
    user = seed.users[0];
  if (!saved)
    for (const edition of db.editions)
      if (edition.effective_from && edition.effective_from > now)
        edition.effective_from = "2025-01-01T00:00:00Z";
  for (const h of db.holds)
    if (
      h.status === "active" &&
      h.expires_at &&
      Date.parse(h.expires_at) <= Date.parse(now)
    )
      h.status = "expired";
  const persist = <T>(value: T) => {
    localStorage.setItem(key, JSON.stringify(db));
    return value;
  };
  function version(r: { row_version: number }) {
    if (r.row_version !== data.row_version)
      fail(409, "This record changed. Review the current version.");
  }
  function paged<T>(rows: T[]) {
    const page = Number(params.page) || 1,
      size = Number(params.page_size) || 10;
    return {
      items: rows.slice((page - 1) * size, page * size),
      pagination: {
        total_items: rows.length,
        total_pages: Math.ceil(rows.length / size),
        page,
        page_size: size,
        has_next: page * size < rows.length,
      },
    };
  }
  const find = <T extends { id: string }>(rows: T[], id: string) =>
    rows.find((r) => r.id === id) ?? fail(404, "Record unavailable.");
  if (url.includes("/reports/operations")) {
    const r = structuredClone(params.event_id ? seed.event : seed.operations);
    if (
      params.event_id &&
      params.event_id !== "15a0ceab-f21a-432a-ae07-000000000002"
    ) {
      r.jobs = [];
      r.shifts = [];
      r.status_counts = [];
      r.distinct_assigned_workers = 0;
    }
    if (params.job_opportunity_id) {
      r.jobs = r.jobs.filter(
        (j) => j.job_opportunity_id === params.job_opportunity_id,
      );
      r.shifts = r.shifts.filter(
        (j) => j.job_opportunity_id === params.job_opportunity_id,
      );
      r.distinct_assigned_workers = r.jobs[0]?.distinct_assigned_workers || 0;
      r.status_counts = r.jobs.length ? seed.jobStatuses : [];
    }
    if (last === "export") {
      const groups = [
        [
          "Summary",
          [{ distinct_assigned_workers: r.distinct_assigned_workers }],
        ],
        ["Statuses", r.status_counts],
        ["Jobs", r.jobs],
        ["Shifts", r.shifts],
      ] as const;
      return exportSheets(
        groups.map(([name, rows]) => ({
          name,
          rows: [
            Object.keys(rows[0] || {}),
            ...rows.map((row) => Object.values(row).map(String)),
          ],
        })),
        params.format,
      );
    }
    return r;
  }
  if (url.includes("/notifications")) {
    if (get) {
      const ar = document.documentElement.lang === "ar";
      return paged(
        db.notices.map((n, i) => ({
          ...n,
          ...(ar
            ? {
                title: seed.arabic[i]?.title || "تأكيد التكليف",
                body: seed.arabic[i]?.body || "راجع جدول التكليف.",
              }
            : {}),
        })),
      );
    }
    const n = find(db.notices, parts[4]);
    n.read_at ??= now;
    persist(n);
    return null;
  }
  if (url.includes("privacy-requests")) {
    if (last === "types") return seed.caseLookups.request_types;
    if (last === "lookups") return seed.caseLookups;
    if (last === "assignees")
      return paged(
        seed.staff.filter((s) => s.email.includes(params.search || "")),
      );
    const admin = url.startsWith("/admin");
    const base = admin ? 3 : 4,
      id = parts[base];
    if (!id) {
      if (get)
        return paged(
          db.cases.filter(
            (c) =>
              (!params.status || c.request_status === params.status) &&
              (!params.request_type_id ||
                c.request_type.id === params.request_type_id) &&
              (!params.assignee_id || c.assignee?.id === params.assignee_id) &&
              (!params.reference ||
                c.request_number.includes(params.reference)) &&
              (!params.overdue || String(c.overdue) === params.overdue) &&
              (!params.due_from ||
                (c.extended_due_at || c.due_at || "") >= params.due_from) &&
              (!params.due_to ||
                (c.extended_due_at || c.due_at || "") <= params.due_to),
          ).map((c) => admin ? c : C.Case.parse(c)),
        );
      const c = C.AdminDetail.parse({
        ...seed.cases[0],
        id: uid(),
        request_type: find(
          seed.caseLookups.request_types,
          data.request_type_id,
        ),
        request_number: "PR-" + String(Date.now()),
        details: data.details || null,
        received_at: now,
        due_at: null,
        status_history: [
          {
            from_status: null,
            to_status: "received",
            changed_at: now,
            changed_by: null,
          },
        ],
      });
      db.cases.unshift(c);
      return persist(admin ? c : C.WorkerDetail.parse(c));
    }
    const c = find(db.cases, id);
    if (get) return admin ? c : C.WorkerDetail.parse(c);
    version(c);
    if (closed.includes(c.request_status)) fail(409, "This case is closed.");
    const previous = c.request_status;
    switch (last) {
      case "assignee":
        c.assignee = find(seed.staff, data.assignee_id);
        break;
      case "status":
        if (previous === "identity_verification" && !c.identity_verified_at)
          fail(409, "Confirm identity first.");
        c.request_status = data.status;
        break;
      case "deadline":
        if (data.due_at <= (c.extended_due_at || c.due_at || ""))
          fail(422, "Choose a later deadline.");
        if (c.due_at) c.extended_due_at = data.due_at;
        else c.due_at = data.due_at;
        c.extension_reason = data.reason;
        break;
      case "identity-confirmation":
        c.identity_verified_at = now;
        break;
      case "resolution":
        c.request_status = data.status;
        c.resolution = data.explanation;
        c.completed_at = now;
        break;
      case "cancel":
        c.request_status = "cancelled";
        c.completed_at = now;
        break;
    }
    if (c.request_status !== previous)
      c.status_history.push({
        from_status: previous,
        to_status: c.request_status,
        changed_at: now,
        changed_by: last === "cancel" ? null : actor,
      });
    c.actions.push({
      action_type: last,
      action_status: data.action_status || "completed",
      performed_at: now,
      performed_by: last === "cancel" ? null : actor,
      note: data.note || data.reason || null,
    });
    c.row_version++;
    return persist(admin ? c : C.WorkerDetail.parse(c));
  }
  if (url.includes("/retention/")) {
    if (last === "lookups") return seed.retention;
    if (last === "targets") {
      const rows =
        params.target_table === "privacy_request"
          ? db.cases.map((c) => ({
              id: c.id,
              reference: c.request_number,
              worker_email: c.requester.email,
              created_at: c.received_at,
            }))
          : [];
      return paged(
        rows.filter((t) =>
          (t.reference + t.worker_email)
            .toLowerCase()
            .includes(String(params.search || "").toLowerCase()),
        ),
      );
    }
    if (parts[3] === "rules") {
      if (get) return paged(db.rules);
      if (parts[4]) {
        const r = find(db.rules, last);
        version(r);
        Object.assign(r, data, { row_version: r.row_version + 1 });
        return persist(r);
      }
      const r = C.Rule.parse({
        ...data,
        id: uid(),
        is_active: true,
        row_version: 1,
        personal_data_category:
          seed.retention.personal_data_categories.find(
            (x) => x.id === data.personal_data_category_id,
          ) || null,
        processing_activity:
          seed.retention.processing_activities.find(
            (x) => x.id === data.processing_activity_id,
          ) || null,
      });
      db.rules.unshift(r);
      return persist(r);
    }
    if (get)
      return paged(
        db.holds.filter(
          (h) =>
            (!params.target_table || params.target_table === h.target_table) &&
            (!params.target_record_id ||
              params.target_record_id === h.target_record_id) &&
            (!params.status || params.status === h.status),
        ),
      );
    if (last === "release") {
      const h = find(db.holds, parts[4]);
      version(h);
      if (h.status !== "active") fail(409, "Hold already released.");
      Object.assign(h, {
        status: "released",
        released_at: now,
        released_by: actor,
        release_reason: data.reason,
        row_version: h.row_version + 1,
      });
      return persist(h);
    }
    const h = C.Hold.parse({
      ...data,
      id: uid(),
      row_version: 1,
      status: "active",
      placed_at: now,
      placed_by: actor,
      expires_at: data.expires_at || null,
      released_at: null,
      released_by: null,
      release_reason: null,
    });
    db.holds.unshift(h);
    return persist(h);
  }
  const publicDocs = db.editions
    .filter(
      (v) =>
        v.version_status === "published" &&
        (!v.effective_from || v.effective_from <= now) &&
        (!v.effective_to || v.effective_to > now),
    )
    .filter(
      (v, _, a) =>
        !a.some(
          (x) =>
            x.document_id === v.document_id &&
            (x.effective_from || "") > (v.effective_from || ""),
        ),
    );
  const publicDoc = (v: z.infer<typeof C.PolicyContent>) => ({
    ...v,
    required_action: v.requires_acceptance ? "accepted" : "acknowledged",
  });
  if (url.includes("/policy-history")) {
    if (last === "users")
      return paged(
        seed.users.filter((u) =>
          (u.email + u.full_name_en + u.full_name_ar)
            .toLowerCase()
            .includes(String(params.q || "").toLowerCase()),
        ),
      );
    if (!url.includes("/versions/"))
      return paged(
        db.history.filter(
          (r) =>
            (!params.user_id || params.user_id === r.user_id) &&
            (!params.version_id || params.version_id === r.version_id) &&
            (!params.purpose_id || params.purpose_id === r.purpose_id),
        ),
      );
  }
  if (
    url.startsWith("/policies") ||
    url.includes("/policy-history/versions/")
  ) {
    if (last === "policies") return publicDocs.map(publicDoc);
    const v =
      (url.startsWith("/admin") ? db.editions : publicDocs).find(
        (r) => r.version_id === last,
      ) ?? fail(404, "Edition unavailable.");
    return {
      ...publicDoc(v),
      locale: params.locale,
      content: v.content[params.locale] || {},
    };
  }
  if (url === "/workers/me/policies")
    return {
      outstanding_documents: publicDocs
        .filter(
          (d) =>
            !db.history.some(
              (h) => h.version_id === d.version_id && !h.purpose_id,
            ),
        )
        .map(publicDoc),
      consent_purposes: db.purposes.filter(
        (p) => p.is_active || p.current_event_id,
      ),
    };
  if (url.startsWith("/workers/me/")) {
    const p = last === "decisions" ? find(db.purposes, parts[4]) : undefined,
      d = p ? undefined : publicDocs.find((v) => v.version_id === parts[4]);
    const existing =
      d &&
      db.history.find(
        (h) =>
          h.version_id === d.version_id &&
          h.action === data.action &&
          !h.purpose_id,
      );
    if (existing) return existing;
    if (!p && !d) fail(409, "Edition changed.");
    if (p) {
      version(p);
      if (data.previous_event_id !== p.current_event_id)
        fail(409, "Decision changed.");
    }
    const h = {
      id: uid(),
      user_id: user.user_id,
      version_id: d?.version_id || null,
      purpose_id: p?.id || null,
      action: data.action || data.decision,
      locale: data.locale,
      occurred_at: now,
      evidence: {
        method: "in_app",
        title: p
          ? data.locale === "ar"
            ? p.name_ar
            : p.name_en
          : data.locale === "ar"
            ? d?.title_ar
            : d?.title_en,
        description: p
          ? data.locale === "ar"
            ? p.description_ar
            : p.description_en
          : undefined,
        version_label: d?.version_label,
      },
    };
    db.history.unshift(h);
    if (p)
      Object.assign(p, {
        decision: data.decision,
        current_event_id: h.id,
        needs_renewal: false,
      });
    return persist(h);
  }
  if (url.includes("/consent-purposes")) {
    if (get) return db.purposes;
    if (last === "consent-purposes") {
      const p = C.Choice.parse({
        ...data,
        id: uid(),
        row_version: 1,
        is_active: true,
        current_event_id: null,
        decision: null,
        needs_renewal: false,
      });
      db.purposes.push(p);
      return persist(p);
    }
    const p = find(db.purposes, last);
    version(p);
    const changed =
      p.description_en !== data.description_en ||
      p.description_ar !== data.description_ar;
    Object.assign(p, data, {
      row_version: p.row_version + 1,
      needs_renewal: p.needs_renewal || (changed && !!p.current_event_id),
    });
    return persist(p);
  }
  if (last === "lookups") return seed.policyLookups;
  if (last === "policies") {
    if (get)
      return paged(
        db.editions.filter(
          (v) =>
            (!params.status || v.version_status === params.status) &&
            (!params.document_id || v.document_id === params.document_id),
        ),
      );
    const v = C.PolicyContent.parse({
      ...db.editions[0],
      ...data,
      document_id: uid(),
      version_id: uid(),
      row_version: 1,
      version_status: "draft",
      published_at: null,
      published_by_user_id: null,
      effective_from: null,
      effective_to: null,
      change_summary: null,
      content: {},
    });
    db.editions.unshift(v);
    return persist(v);
  }
  const v =
    db.editions.find((v) => v.version_id === parts[4]) ??
    fail(404, "Edition unavailable.");
  if (get) return v;
  version(v);
  if (last === "revise") {
    const next = {
      ...v,
      version_label: data.version_label,
      version_id: uid(),
      row_version: 1,
      version_status: "draft",
      effective_from: null,
      effective_to: null,
      published_at: null,
      published_by_user_id: null,
    };
    db.editions.unshift(next);
    return persist(next);
  }
  if (last === "publish") {
    if (!v.content.en || !v.content.ar)
      fail(422, "Both translations are required.");
    const effective = data.effective_from || now;
    const previous = publicDocs.find(
      (other) => other.document_id === v.document_id,
    );
    if (
      db.editions.some(
        (other) =>
          other.document_id === v.document_id &&
          other.version_status === "published" &&
          other.effective_from &&
          other.effective_from > now,
      )
    )
      fail(409, "A release is already scheduled.");
    if (previous) previous.effective_to = effective;
    v.version_status = "published";
    v.published_at = now;
    v.effective_from = data.effective_from || now;
  } else if (last === "retire") {
    if (v.effective_from && v.effective_from > now) {
      const prior = db.editions.find(
        (other) =>
          other.document_id === v.document_id &&
          other.effective_to === v.effective_from,
      );
      if (prior) prior.effective_to = null;
    }
    v.version_status = "retired";
  } else Object.assign(v, data, { content: { ...v.content, ...data.content } });
  v.row_version++;
  return persist(v);
}

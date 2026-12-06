import type { AxiosRequestConfig } from "axios";
import { ApiError } from "../api/client";
import seed from "./fixtures/staffRecords.json";
import { assessmentContext } from "./previewOperations";
import type { Rating, Payment } from "../features/staffRecords/data";
import { validAmount } from "../features/staffRecords/data";
type Audit = {
  operation: string;
  actor_email: string | null;
  changed_at: string;
  changed_fields: string[];
};
type Store = {
  ratings: Rating[];
  payments: Payment[];
  audit: Record<string, Audit[]>;
};
const key = "matloob.preview.staff-records.v2",
  email = "supervisor@matloob.example";
function fail(status: number, message: string): never {
  throw new ApiError("record_error", status, 0, {}, undefined, message);
}
function database(): Store {
  const saved = localStorage.getItem(key);
  if (saved) return JSON.parse(saved);
  return structuredClone({
    ratings: seed.ratings,
    payments: seed.payments,
    audit: Object.fromEntries(
      seed.ratings.map((r) => [
        r.id,
        [
          {
            operation: "INSERT",
            actor_email: r.assessor_email,
            changed_at: r.rated_at,
            changed_fields: [
              "performance_score",
              "behaviour_score",
              "comments",
            ],
          },
        ],
      ]),
    ),
  });
}
function paged<T>(rows: T[], page: number, size: number) {
  return {
    items: rows.slice((page - 1) * size, page * size),
    pagination: {
      page,
      page_size: size,
      total_items: rows.length,
      total_pages: Math.ceil(rows.length / size),
      has_next: page * size < rows.length,
    },
  };
}
export async function previewStaffRecords({
  url = "",
  method = "GET",
  params = {},
  data = {},
}: AxiosRequestConfig) {
  const m = method.toUpperCase(),
    parts = url.split("/"),
    page = Number(params.page || 1),
    size = Number(params.page_size || 10);
  if (url === "/reference-data/currencies") return seed.currencies;
  if (url === "/admin/finance/lookups/payment-methods") return seed.methods;
  if (url === "/admin/finance/lookups/workers")
    return paged(
      seed.workers.filter((w) =>
        (w.full_name_en + w.full_name_ar)
          .toLowerCase()
          .includes(String(params.q || "").toLowerCase()),
      ),
      page,
      size,
    );
  if (/^\/admin\/finance\/lookups\/workers\/[^/]+\/assignments$/.test(url))
    return parts[5] === seed.workers[0].id ? seed.worker_work : [];
  if (url === "/admin/workers/" + seed.workers[0].id + "/bank-accounts")
    return seed.authorized_bank_read;
  if (url === "/admin/workers/" + seed.workers[1].id + "/bank-accounts")
    return [];
  if (!url.includes("/ratings") && !url.startsWith("/admin/finance/payments"))
    return;
  const db = database(),
    save = () => localStorage.setItem(key, JSON.stringify(db)),
    now = new Date().toISOString();
  if (parts[2] === "workers")
    return paged(
      db.ratings.filter((r) => r.worker_profile_id === parts[3]),
      page,
      size,
    );
  if (parts[2] === "assignments") {
    const ctx = assessmentContext(parts[3]);
    if (
      !ctx?.periods.length ||
      ctx.periods.some((p) => Date.parse(p.ends_at) > Date.parse("2027-02-01"))
    )
      fail(409, "The confirmed assignment must finish first.");
    if (
      db.ratings.some(
        (r) =>
          r.assignment_record_id === parts[3] &&
          r.rated_by_user_id === "preview-admin",
      )
    )
      fail(409, "You already assessed this assignment.");
    const r: Rating = {
      ...ctx,
      ...data,
      id: crypto.randomUUID(),
      assignment_record_id: parts[3],
      rated_by_user_id: "preview-admin",
      assessor_email: email,
      rated_at: now,
      row_version: 1,
    };
    db.ratings.unshift(r);
    db.audit[r.id] = [
      {
        operation: "INSERT",
        actor_email: email,
        changed_at: now,
        changed_fields: Object.keys(data),
      },
    ];
    save();
    return r;
  }
  if (parts[2] === "ratings") {
    const r = db.ratings.find((v) => v.id === parts[3]);
    if (!r) fail(404, "Assessment unavailable.");
    if (m === "GET") return db.audit[r.id];
    if (r.rated_by_user_id !== "preview-admin")
      fail(403, "Only the assessor can edit.");
    if (r.row_version !== data.row_version)
      fail(409, "The assessment changed.");
    const { row_version, ...changes } = data;
    Object.assign(r, changes, { row_version: row_version + 1 });
    db.audit[r.id].push({
      operation: "UPDATE",
      actor_email: email,
      changed_at: now,
      changed_fields: Object.keys(changes),
    });
    save();
    return r;
  }
  if (m === "GET" && (!parts[4] || parts[4] === "export")) {
    const matches = db.payments
      .filter((p) =>
        Object.entries(params).every(
          ([k, v]) =>
            !v ||
            (k === "date_from"
              ? p.payment_date >= String(v)
              : k === "date_to"
                ? p.payment_date <= String(v)
                : [
                      "payment_method",
                      "status",
                      "currency_code",
                      "worker_profile_id",
                      "job_opportunity_id",
                    ].includes(k)
                  ? p[k as keyof Payment] === v
                  : true),
        ),
      )
      .sort(
        (a, b) =>
          b.payment_date.localeCompare(a.payment_date) ||
          b.id.localeCompare(a.id),
      );
    const totals = [
      ...new Set(
        matches
          .filter((p) => p.status === "recorded")
          .map((p) => p.currency_code),
      ),
    ].map((currency_code) => {
      const rows = matches.filter(
        (p) => p.currency_code === currency_code && p.status === "recorded",
      );
      return {
        currency_code,
        payment_count: rows.length,
        total_amount: (
          rows.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0) /
          100
        ).toFixed(2),
      };
    });
    if (parts[4] === "export") {
      const { exportLedger } = await import("./previewLedgerExport");
      return exportLedger(matches, totals, params.format);
    }
    return { ...paged(matches, page, size), totals };
  }
  let p = db.payments.find((p) => p.id === parts[4]);
  if (!parts[4] && m === "POST") {
    const worker = seed.workers.find((w) => w.id === data.worker_profile_id);
    if (!worker) fail(422, "Choose a worker.");
    const w = seed.worker_work.find(
      (w) =>
        w.job_opportunity_id === data.job_opportunity_id &&
        (!data.assignment_record_id ||
          w.assignment_record_id === data.assignment_record_id) &&
        (!data.assignment_shift_id ||
          w.assignment_shift_id === data.assignment_shift_id),
    );
    if (data.job_opportunity_id && (!w || worker.id !== seed.workers[0].id))
      fail(422, "Choose work for this worker.");
    p = {
      ...data,
      id: crypto.randomUUID(),
      full_name_en: worker.full_name_en,
      full_name_ar: worker.full_name_ar,
      title_en: w?.title_en,
      title_ar: w?.title_ar,
      shift_starts_at: data.assignment_shift_id ? w?.starts_at : null,
      shift_ends_at: data.assignment_shift_id ? w?.ends_at : null,
      status: "recorded",
      revisions: [],
      current_revision_id: "",
    } as Payment;
    db.payments.unshift(p);
  }
  if (!p) fail(404, "Payment unavailable.");
  if (parts[7] === "receipts") {
    const r = p.revisions.find((r) => r.id === parts[6]);
    if (!r) fail(404, "Revision unavailable.");
    const cache = await caches.open("matloob-preview-receipts");
    if (m === "POST") {
      if (p.current_revision_id !== r.id || p.status !== "recorded")
        fail(409, "The current revision changed.");
      const f = data.get("file") as File,
        receipt = {
          id: crypto.randomUUID(),
          original_filename: f.name,
          mime_type: f.type,
          size_bytes: f.size,
        };
      await cache.put(
        url + "/" + receipt.id,
        new Response(f, { headers: { "Content-Type": f.type } }),
      );
      r.attachments.push(receipt);
      save();
      return receipt;
    }
    const stored = await cache.match(url);
    if (stored) return stored.blob();
    if (parts[8] === seed.payments[0].revisions[0].attachments[0].id)
      return new Blob(
        [Uint8Array.from(atob(seed.pdf), (c) => c.charCodeAt(0))],
        { type: "application/pdf" },
      );
    fail(404, "Receipt unavailable.");
  }
  if (m === "GET") return p;
  if (
    p.status === "voided" ||
    (parts[4] && p.current_revision_id !== data.current_revision_id)
  )
    fail(409, "The payment changed. Review its revisions.");
  const voiding = parts[5] === "void",
    v = voiding ? p.revisions[0] : data;
  if (!validAmount(String(v.amount)))
    fail(422, "Enter a valid positive amount.");
  const fields = {
    payment_date: v.payment_date,
    payment_method: v.payment_method,
    currency_code: v.currency_code,
    amount: v.amount,
    notes: v.notes,
    external_transaction_reference: v.external_transaction_reference,
  };
  const r = {
    ...fields,
    id: crypto.randomUUID(),
    revision_number: p.revisions.length + 1,
    record_status: voiding ? "voided" : "recorded",
    recorded_at: now,
    recorded_by_email: email,
    change_reason: data.change_reason || null,
    attachments: [],
  };
  p.revisions.unshift(r);
  Object.assign(p, fields, {
    status: r.record_status,
    current_revision_id: r.id,
  });
  save();
  return p;
}

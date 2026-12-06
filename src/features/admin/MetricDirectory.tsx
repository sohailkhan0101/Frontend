import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import {discoveryApi} from "../../api/discovery.api";
import { apiError, request } from "../../api/client";
import { Select } from "../../components/ui/Select";
import { usePreferences } from "../../stores/preferences";
import { AdminPagination } from "./AdminPagination";
import type { AdminIdentity } from "./access";

const text = z.string().nullish();
const title = { title_en: text, title_ar: text };
const name = { full_name_en: text, full_name_ar: text };
const workerName = z.object(name);
const pagination = z.object({ total_items: z.number() });
const paged = <T,>(item: z.ZodType<T>) =>
  z.object({ items: item.array(), pagination });
const coverage = {
  required_slots: z.number(),
  assigned_slots: z.number(),
  pending_slots: z.number(),
};
const shift = z.object({
  job_shift_occurrence_id: z.string(),
  shift_name_en: z.string(),
  shift_name_ar: z.string(),
  starts_at: z.string(),
  headcount_required: z.number(),
  assigned_count: z.number(),
  pending_count: z.number(),
});
const report = z.object({
  jobs: z
    .object({ ...title, ...coverage, job_opportunity_id: z.string() })
    .array(),
});
const jobs = paged(
  z.object({
    ...title,
    id: z.string(),
    role: z.object({ name_en: z.string(), name_ar: z.string() }),
  }),
);
const applicants = paged(
  workerName.extend({
    id: z.string(),
    role_name_en: z.string(),
    role_name_ar: z.string(),
    submitted_at: z.string(),
  }),
);
const payments = paged(
  workerName.extend({
    ...title,
    id: z.string(),
    payment_date: z.string(),
    amount: z.string(),
    currency_code: z.string(),
    status: z.string(),
  }),
);
const policies = paged(
  z.object({
    ...title,
    version_id: z.string(),
    version_label: z.string(),
    change_summary: text,
  }),
);
type Row = { key: string; cells: string[]; destination?: string };
type Directory = {
  headings: string[];
  rows: Row[];
  total: number;
  local?: boolean;
};
type Section = "applications" | "payments" | "reports" | "policies";
export function isMetricDirectory(s?: string): s is Section {
  return (
    s === "applications" ||
    s === "payments" ||
    s === "reports" ||
    s === "policies"
  );
}

async function load(
  section: Section,
  job: string | null,
  page: number,
  size: number,
  locale: string,
  canReadOperations: boolean,
  canInspectShifts: boolean,
): Promise<Directory> {
  const ar = locale === "ar";
  const label = (
    en: string | null | undefined,
    arabic: string | null | undefined,
  ) => (ar ? arabic || en : en || arabic) || "—";
  const params = { page, page_size: size };
  const jobLabel = label("Job opportunity", "فرصة العمل"),
    workerLabel = label("Worker", "العامل");
  if (section === "reports" && canReadOperations) {
    const headings = [
      label("Required slots", "الورديات المطلوبة"),
      label("Assigned", "المعينون"),
      label("Pending", "قيد الانتظار"),
    ];
    if (job && canInspectShifts) {
      const data = await request(
        { url: "/admin/jobs/" + encodeURIComponent(job) + "/staffing" },
        z.object({ occurrences: shift.array(), timezone: z.string() }),
        "access",
      );
      const rows = data.occurrences.map((s) => ({
        key: s.job_shift_occurrence_id,
        cells: [
          label(s.shift_name_en, s.shift_name_ar),
          new Date(s.starts_at).toLocaleString(locale, {
            timeZone: data.timezone,
          }),
          ...[s.headcount_required, s.assigned_count, s.pending_count].map(
            (n) => n.toLocaleString(locale),
          ),
        ],
      }));
      return {
        headings: [
          label("Shift", "الوردية"),
          label("Start time", "وقت البدء"),
          ...headings,
        ],
        rows,
        total: rows.length,
        local: true,
      };
    }
    const data = await request(
      { url: "/admin/reports/operations" },
      report,
      "access",
    );
    const rows = data.jobs.map((j) => ({
      key: j.job_opportunity_id,
      cells: [
        label(j.title_en, j.title_ar),
        ...[j.required_slots, j.assigned_slots, j.pending_slots].map((n) =>
          n.toLocaleString(locale),
        ),
      ],
      destination: canInspectShifts
        ? "/admin/applications?tab=staffing&job=" + encodeURIComponent(j.job_opportunity_id)
        : undefined,
    }));
    return {
      headings: [jobLabel, ...headings],
      rows,
      total: rows.length,
      local: true,
    };
  }
  if (section === "payments" || section === "reports") {
    const data = await request(
      { url: "/admin/finance/payments", params },
      payments,
      "access",
    );
    return {
      headings: [
        workerLabel,
        jobLabel,
        label("Payment date", "تاريخ الدفع"),
        label("Amount", "المبلغ"),
        label("Status", "الحالة"),
      ],
      total: data.pagination.total_items,
      rows: data.items.map((p) => ({
        key: p.id,
        cells: [
          label(p.full_name_en, p.full_name_ar),
          label(p.title_en, p.title_ar),
          p.payment_date,
          new Intl.NumberFormat(locale, {
            style: "currency",
            currency: p.currency_code,
          }).format(Number(p.amount)),
          p.status === "voided"
            ? label("Voided", "ملغى")
            : label("Recorded", "مسجل"),
        ],
      })),
    };
  }
  if (section === "policies") {
    const data = await request(
      { url: "/admin/policies", params: { ...params, status: "draft" } },
      policies,
      "access",
    );
    return {
      headings: [
        label("Draft policy", "مسودة السياسة"),
        label("Version", "الإصدار"),
        label("Change summary", "ملخص التغيير"),
      ],
      total: data.pagination.total_items,
      rows: data.items.map((p) => ({
        key: p.version_id,
        cells: [
          label(p.title_en, p.title_ar),
          p.version_label,
          p.change_summary || "—",
        ],
      })),
    };
  }
  if (!job) {
    const data = await request({ url: "/admin/jobs", params }, jobs, "access").catch(error=>{
      if(apiError(error).status!==403)throw error;
      return discoveryApi.jobs({view:"all"},page,undefined,{page_size:size});
    });
    return {
      headings: [jobLabel, label("Occupational role", "الدور المهني")],
      total: data.pagination.total_items,
      rows: data.items.map((j) => ({
        key: j.id,
        destination: "?job=" + encodeURIComponent(j.id),
        cells: [
          label(j.title_en, j.title_ar) === "—"
            ? label(j.role.name_en, j.role.name_ar)
            : label(j.title_en, j.title_ar),
          label(j.role.name_en, j.role.name_ar),
        ],
      })),
    };
  }
  const data = await request(
    { url: "/admin/jobs/" + encodeURIComponent(job) + "/applications", params },
    applicants,
    "access",
  );
  return {
    headings: [
      workerLabel,
      label("Occupational role", "الدور المهني"),
      label("Submitted", "تاريخ التقديم"),
    ],
    total: data.pagination.total_items,
    rows: data.items.map((a) => ({
      key: a.id,
      cells: [
        label(a.full_name_en, a.full_name_ar),
        label(a.role_name_en, a.role_name_ar),
        new Date(a.submitted_at).toLocaleString(locale),
      ],
    })),
  };
}
export function MetricDirectory({
  section,
  viewer,
}: {
  section: Section;
  viewer: AdminIdentity;
}) {
  const { locale } = usePreferences(),
    ar = locale === "ar";
  const [params] = useSearchParams(),
    job = params.get("job");
  const [page, setPage] = useState(1),
    [size, setSize] = useState(10),
    [attempt, retry] = useState(0);
  const [data, setData] = useState<Directory>(),
    [error, setError] = useState("");
  const canReadOperations = viewer.permissions.includes(
    "operational_report.read",
  );
  const canInspectShifts = viewer.permissions.includes("application.select");
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError("");
    load(section, job, page, size, locale, canReadOperations, canInspectShifts)
      .then((r) => {
        if (active) setData(r);
      })
      .catch((e) => {
        if (active)
          setError(
            apiError(e).safeMessage ||
              (ar ? "تعذر تحميل السجلات." : "Unable to load records."),
          );
      });
    return () => {
      active = false;
    };
  }, [
    section,
    job,
    page,
    size,
    locale,
    attempt,
    canReadOperations,
    canInspectShifts,
  ]);
  const start = (page - 1) * size,
    total = data?.total ?? 0;
  return (
    <section className="admin-staff">
      {job && (
        <Link className="text-link" to={"/admin/" + section}>
          {ar ? "العودة إلى القائمة" : "Back to list"}
        </Link>
      )}
      {section === "applications" && !job && (
        <p>
          {ar
            ? "اختر فرصة عمل لعرض المتقدمين."
            : "Choose a job to view its applicants."}
        </p>
      )}
      <div className="staff-directory-body">
        {error ? (
          <p role="alert">
            {error}{" "}
            <button onClick={() => retry((n) => n + 1)}>
              {ar ? "إعادة المحاولة" : "Retry"}
            </button>
          </p>
        ) : !data ? (
          <p role="status">{ar ? "جارٍ التحميل…" : "Loading records…"}</p>
        ) : (
          <table className="staff-table">
            <thead>
              <tr>
                {data.headings.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(data.local
                ? data.rows.slice(start, start + size)
                : data.rows
              ).map((r) => (
                <tr key={r.key}>
                  {r.cells.map((cell, i) => (
                    <td key={i}>
                      {i === 0 && r.destination ? (
                        <Link to={r.destination}>{cell}</Link>
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {!data.rows.length && (
                <tr>
                  <td colSpan={data.headings.length}>
                    {ar ? "لا توجد سجلات." : "No records to display."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {data && (
        <footer className="staff-pagination">
          <div className="staff-page-summary">
            <span>
              {ar ? "عرض" : "Showing"} {total ? start + 1 : 0}–
              {Math.min(start + size, total)} {ar ? "من" : "of"} {total}
            </span>
            <Select
              hideLabel
              label={ar ? "صفوف لكل صفحة" : "Rows per page"}
              value={String(size)}
              onValueChange={(v) => {
                setSize(Number(v));
                setPage(1);
              }}
            >
              {[5, 10, 25, 50].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
            </Select>
          </div>
          <AdminPagination
            page={page}
            pages={Math.max(1, Math.ceil(total / size))}
            onChange={setPage}
          />
        </footer>
      )}
    </section>
  );
}

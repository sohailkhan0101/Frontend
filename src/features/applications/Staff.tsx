import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { discoveryApi } from "../../api/discovery.api";
import type { AdminIdentity } from "../admin/access";
import { AdminPagination } from "../admin/AdminPagination";
import { Select } from "../../components/ui/Select";
import { referenceDataApi } from "../../api/reference-data.api";
import { ReadState } from "../jobs/discoveryUi";
import { hiring } from "./data";
import { useHiringRead, useHiringAction, useHiringText } from "./shared";
import { CandidateDetail, Staffing } from "./StaffDetail";

export function StaffHiring({
  viewer,
  job,
}: {
  viewer: AdminIdentity;
  job: string;
}) {
  const { say, local, name, status, when } = useHiringText(),
    [p, set] = useSearchParams();
  const review = viewer.permissions.includes("application.review"),
    invite = viewer.permissions.includes("invitation.send"),
    select = viewer.permissions.includes("application.select");
  const tabs = [
    [review, "applicants", say("Applicants", "المتقدمون")],
    [invite, "candidates", say("Find candidates", "البحث عن مرشحين")],
    [invite, "sent", say("Sent invitations", "الدعوات المرسلة")],
    [select, "staffing", say("Staffing", "التغطية")],
  ] as const;
  const available = tabs.filter(([allowed]) => allowed),
    tab =
      available.find(([, key]) => key === p.get("tab"))?.[1] ??
      available[0]?.[1];
  const id = p.get("applicant"),
    page = Math.max(1, Number(p.get("page")) || 1),
    size = Number(p.get("size")) || 10;
  function change(key: string, value: string | string[]) {
    const next = new URLSearchParams(p);
    next.delete(key);
    if (key === "applicant") next.delete("version");
    if (key !== "page" && key !== "applicant") next.delete("page");
    for (const v of Array.isArray(value) ? value : [value])
      if (v) next.append(key, v);
    set(next);
  }
  const params = { page, page_size: size },
    filter = p.get("status") || "",
    approval = p.get("approval") || "",
    search = p.get("search") || "",
    cities = p.getAll("city"),
    times = p.getAll("time");
  const [term, setTerm] = useState(""),
    [labels, setLabels] = useState<Record<string, string>>({});
  const cityOptions = useHiringRead(
    ["candidate-cities", term],
    async () => {
      const sa = (
        await referenceDataApi.countries(undefined, "Saudi Arabia")
      ).countries.find((c) => c.iso2 === "SA");
      return sa
        ? (await referenceDataApi.cities(sa.id, undefined, undefined, term))
            .cities
        : [];
    },
    !id && tab === "candidates" && term.trim().length >= 2,
  );
  const options = useHiringRead(["options"], hiring.options, review);
  const queue = useHiringRead(
    ["queue", job, page, size, filter, approval],
    () =>
      hiring.queue(job, {
        ...params,
        status: filter || undefined,
        approvals_current: approval ? approval === "true" : undefined,
      }),
    !id && tab === "applicants",
  );
  const candidates = useHiringRead(
    ["candidate", job, page, size, search, cities, times],
    () =>
      hiring.candidates(job, {
        ...params,
        search: search || undefined,
        city_ids: cities,
        time_periods: times,
      }),
    !id && tab === "candidates",
  );
  const sent = useHiringRead(
    ["sent", job, page, size],
    () => hiring.sent(job, params),
    !id && tab === "sent",
  );
  const posting = useHiringRead(
    ["staffing-posting", job],
    () => discoveryApi.job(job),
    !id,
  );
  const action = useHiringAction();
  if (id)
    return (
      <CandidateDetail
        viewer={viewer}
        job={job}
        id={id}
        back={() => change("applicant", "")}
      />
    );
  const result =
    tab === "applicants" ? queue : tab === "candidates" ? candidates : sent;
  return (
    <section className="admin-staff">
      <Link to="/admin/applications">
        ← {say("Back to jobs", "العودة للوظائف")}
      </Link>
      {posting.data && (
        <h2>{local(posting.data.title_en, posting.data.title_ar)}</h2>
      )}
      <nav className="discovery-links">
        {available.map(([, key, title]) => (
          <button
            className="text-link"
            aria-pressed={tab === key}
            key={key}
            onClick={() => change("tab", key)}
          >
            {title}
          </button>
        ))}
      </nav>
      {tab === "staffing" ? (
        <Staffing job={job} />
      ) : (
        <>
          <div className="staff-tools hiring-toolbar">
            {tab === "applicants" && (
              <>
                <Select
                  label={say("Application status", "حالة الطلب")}
                  value={filter}
                  onValueChange={(v) => change("status", v)}
                >
                  <option value="">{say("All statuses", "كل الحالات")}</option>
                  {options.data?.application_statuses.map((o) => (
                    <option key={o.code} value={o.code}>
                      {name(o)}
                    </option>
                  ))}
                </Select>
                <Select
                  label={say("Approvals", "الموافقات")}
                  value={approval}
                  onValueChange={(v) => change("approval", v)}
                >
                  <option value="">
                    {say("All applicants", "كل المتقدمين")}
                  </option>
                  <option value="true">
                    {say("Both current", "موافقتان ساريتان")}
                  </option>
                  <option value="false">
                    {say("Approval needed", "يتطلب موافقة")}
                  </option>
                </Select>
              </>
            )}
            {tab === "candidates" && (
              <>
                <input
                  type="search"
                  aria-label={say("Worker name", "اسم العامل")}
                  placeholder={say("Search by name", "البحث بالاسم")}
                  value={search}
                  onChange={(e) => change("search", e.target.value)}
                />
                <Select
                  label={say("Preferred cities", "المدن المفضلة")}
                  searchable
                  value=""
                  onSearchChange={setTerm}
                  onValueChange={(v) => {
                    if (!cities.includes(v)) {
                      setLabels({
                        ...labels,
                        [v]: name(cityOptions.data?.find((c) => c.id === v)),
                      });
                      change("city", [...cities, v]);
                    }
                  }}
                >
                  <option value="">
                    {say("Type to find a city", "اكتب للبحث عن مدينة")}
                  </option>
                  {cityOptions.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {name(c)}
                    </option>
                  ))}
                </Select>
                {cities.map((c) => (
                  <button
                    key={c}
                    onClick={() =>
                      change(
                        "city",
                        cities.filter((v) => v !== c),
                      )
                    }
                  >
                    {labels[c] || say("Selected city", "مدينة محددة")} ×
                  </button>
                ))}
                {["morning", "night"].map((v) => (
                  <label key={v}>
                    <input
                      type="checkbox"
                      checked={times.includes(v)}
                      onChange={() =>
                        change(
                          "time",
                          times.includes(v)
                            ? times.filter((t) => t !== v)
                            : [...times, v],
                        )
                      }
                    />
                    {status(v)}
                  </label>
                ))}
              </>
            )}
          </div>
          {result.isError || !result.data ? (
            <ReadState error={result.error} retry={result.refetch} />
          ) : (
            <>
              <div className="staff-directory-body">
                <table className="staff-table">
                  <thead>
                    <tr>
                      <th>{say("Worker", "العامل")}</th>
                      <th>
                        {tab === "candidates"
                          ? say("Action", "الإجراء")
                          : say("Status", "الحالة")}
                      </th>
                      {tab !== "candidates" && (
                        <th>
                          {tab === "sent"
                            ? say("Invited / responded", "الدعوة / الرد")
                            : say("Submitted", "وقت التقديم")}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {tab === "applicants" &&
                      queue.data?.items.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <button
                              className="text-link"
                              onClick={() => change("applicant", r.id)}
                            >
                              {local(r.full_name_en, r.full_name_ar)}
                            </button>
                          </td>
                          <td>{status(r.status)}</td>
                          <td>{when(r.submitted_at, "Asia/Riyadh")}</td>
                        </tr>
                      ))}
                    {tab === "candidates" &&
                      candidates.data?.items.map((r) => (
                        <tr key={r.worker_profile_id}>
                          <td>{local(r.full_name_en, r.full_name_ar)}</td>
                          <td>
                            <button
                              disabled={action.busy}
                              onClick={() =>
                                void action.run(async () => {
                                  try {
                                    await hiring.invite(
                                      job,
                                      r.worker_profile_id,
                                    );
                                  } finally {
                                    change("tab", "sent");
                                  }
                                })
                              }
                            >
                              {say("Invite", "دعوة")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    {tab === "sent" &&
                      sent.data?.items.map((r) => (
                        <tr key={r.id}>
                          <td>{local(r.full_name_en, r.full_name_ar)}</td>
                          <td>{status(r.status)}</td>
                          <td>
                            {when(r.invited_at, "Asia/Riyadh")} ·{" "}
                            {when(r.responded_at, "Asia/Riyadh") || "—"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!result.data.items.length && (
                  <p>{say("No matching records.", "لا توجد سجلات مطابقة.")}</p>
                )}
              </div>
              <footer className="staff-pagination">
                <div className="staff-page-summary">
                  <span>
                    {result.data.pagination.total_items
                      ? 1 + (page - 1) * size
                      : 0}
                    –{Math.min(page * size, result.data.pagination.total_items)}{" "}
                    / {result.data.pagination.total_items}
                  </span>
                  <Select
                    label={say("Rows per page", "عدد الصفوف")}
                    value={String(size)}
                    onValueChange={(v) => change("size", v)}
                  >
                    {[10, 25, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </div>
                <AdminPagination
                  page={page}
                  pages={result.data.pagination.total_pages}
                  onChange={(v) => change("page", String(v))}
                />
              </footer>
            </>
          )}
        </>
      )}
      {action.error && <p role="alert">{action.error}</p>}
    </section>
  );
}

import { useLabels } from "./labels";
import { useState } from "react";

import { exportReport } from "../../api/reportExport";
import { Payments } from "../staffRecords/Payments";
import { operations } from "../assignments/data";
import type { AdminIdentity } from "../admin/access";
import { useHiringText, useHiringRead } from "../applications/shared";
import { OperationalReport } from "./contracts";
import { Pick, Results, Table, useRead, useView, useWork } from "./shared";
export function Reports({ viewer }: { viewer: AdminIdentity }) {
  const { human } = useLabels();
  const { say, local, when } = useHiringText(),
    { p, change } = useView(),
    can = (k: string) => viewer.permissions.includes(k),
    op = can("operational_report.read"),
    finance = can("payment.read"),
    money = finance && (!op || p.get("report") === "finance"),
    event = p.get("event") || "",
    job = p.get("job") || "",
    params = {
      event_id: event || undefined,
      job_opportunity_id: job || undefined,
    },
    url = "/admin/reports/operations",
    work = useWork();
  const report = useRead(url, OperationalReport, params, op && !money),
    baseline = useRead(
      url,
      OperationalReport,
      { event_id: event || undefined },
      op && !money && !!job,
    );
  const [search, setSearch] = useState(""),
    events = useHiringRead(
      ["report-events", search],
      () => operations.events(1, search, 50),
      op && !money && can("job.manage"),
    );
  return (
    <section className="staff-directory-body forms-stack forms-workspace governance-view">
      {op && finance && (
        <Pick
          label={say("Report", "التقرير")}
          value={money ? "finance" : "operations"}
          change={(v) => change({ report: v, page: p.get("page") || "" })}
          options={[
            { value: "operations", label: say("Operations", "العمليات") },
            { value: "finance", label: say("Finance", "المالية") },
          ]}
        />
      )}
      {money ? (
        <Payments
          viewer={{
            ...viewer,
            permissions: viewer.permissions.filter((k) =>
              ["payment.read", "payment.export"].includes(k),
            ),
          }}
        />
      ) : (
        <>
          <div className="forms-inline">
            {event && !can("job.manage") && (
              <button onClick={() => change({ event: "", job: "" })}>
                {say("Clear event scope", "مسح نطاق الفعالية")}
              </button>
            )}
            {events.isError && <Results q={events}>{() => null}</Results>}
            {can("job.manage") && (
              <>
                <label>
                  {say("Find event", "البحث عن فعالية")}
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <Pick
                  label={say("Event", "الفعالية")}
                  value={event}
                  change={(v) =>
                    change({ event: v, job: "", page: p.get("page") || "" })
                  }
                  options={(events.data?.items || []).map((e) => ({
                    value: e.id,
                    label: local(e.name_en, e.name_ar),
                  }))}
                />
              </>
            )}
            <Pick
              label={say("Job", "الوظيفة")}
              value={job}
              change={(v) => change({ job: v, page: p.get("page") || "" })}
              options={((job ? baseline : report).data?.jobs || []).map(
                (j) => ({
                  value: j.job_opportunity_id,
                  label: local(j.title_en, j.title_ar),
                }),
              )}
            />
            {can("operational_report.export") &&
              ["csv", "xlsx"].map((format) => (
                <button
                  disabled={work.busy || !report.data}
                  key={format}
                  onClick={() =>
                    void work.perform(async () => {
                      const file = await exportReport(
                        url + "/export",
                        params,
                        format,
                      );
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(file);
                      a.download =
                        file instanceof File
                          ? file.name
                          : "operations." + format;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                    })
                  }
                >
                  {say("Download", "تنزيل")} {format.toUpperCase()}
                </button>
              ))}
          </div>
          {work.error && <p role="alert">{work.error}</p>}
          <Results q={report}>
            {(r) => (
              <>
                <strong>
                  {say("Distinct assigned workers", "العاملون المعينون")} ·{" "}
                  {r.distinct_assigned_workers}
                </strong>
                {!r.jobs.length && !r.status_counts.length && (
                  <p>
                    {say(
                      "No matching operational records",
                      "لا توجد سجلات تشغيلية مطابقة",
                    )}
                  </p>
                )}
                {[...new Set(r.status_counts.map((c) => c.group))].map(
                  (group) => (
                    <div key={group}>
                      <h3>{human(group)}</h3>
                      {r.status_counts
                        .filter((c) => c.group === group)
                        .map((c) => (
                          <span key={c.status}>
                            {human(c.status)} · {c.count}　
                          </span>
                        ))}
                    </div>
                  ),
                )}
                {r.jobs.map((j) => (
                  <article
                    className="opportunity-card forms-stack"
                    key={j.job_opportunity_id}
                  >
                    <h3>{local(j.title_en, j.title_ar)}</h3>
                    <Table
                      head={[
                        say("Schedule", "الجدول"),
                        say("People", "الأفراد"),
                        say("Required", "المطلوب"),
                        say("Assigned", "المعين"),
                        say("Pending", "المعلق"),
                      ]}
                      rows={[
                        [
                          human(j.schedule_mode),
                          j.distinct_assigned_workers,
                          j.required_slots,
                          j.assigned_slots,
                          j.pending_slots,
                        ],
                      ]}
                    />
                    {r.shifts.some(
                      (s) => s.job_opportunity_id === j.job_opportunity_id,
                    ) && (
                      <Table
                        head={[
                          say("Shift", "الوردية"),
                          "Asia/Riyadh",
                          say("Coverage", "التغطية"),
                          say(
                            "Required / assigned / pending / available",
                            "المطلوب / المعين / المعلق / المتاح",
                          ),
                        ]}
                        rows={r.shifts
                          .filter(
                            (s) =>
                              s.job_opportunity_id === j.job_opportunity_id,
                          )
                          .map((s) => [
                            local(s.name_en, s.name_ar),
                            when(s.starts_at, "Asia/Riyadh") +
                              " – " +
                              when(s.ends_at, "Asia/Riyadh"),
                            human(s.status) + " · " + human(s.coverage_label),
                            [
                              s.headcount_required,
                              s.assigned_count,
                              s.pending_count,
                              s.available_count,
                            ].join(" / "),
                          ])}
                      />
                    )}
                  </article>
                ))}
              </>
            )}
          </Results>
        </>
      )}
    </section>
  );
}

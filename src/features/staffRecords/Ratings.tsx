import { useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Select } from "../../components/ui/Select";
import { Button } from "../../components/ui/primitives";
import { AdminPagination } from "../admin/AdminPagination";
import type { AdminIdentity } from "../admin/access";
import {
  useHiringRead,
  useHiringAction,
  useHiringText,
} from "../applications/shared";
import { ReadState } from "../jobs/discoveryUi";
import { apiError } from "../../api/client";
import { records, findAssessment, type Rating } from "./data";
export function Ratings({ viewer }: { viewer: AdminIdentity }) {
  const [p] = useSearchParams(),
    worker = p.get("worker") || "",
    assignment = p.get("assignment") || "",
    context = useLocation().state;
  const { say, local, when } = useHiringText(),
    read = viewer.permissions.includes("rating.read"),
    write = viewer.permissions.includes("rating.write");
  const [page, setPage] = useState(1),
    [size, setSize] = useState(2),
    [audit, setAudit] = useState(""),
    [editing, edit] = useState<Rating | null>(),
    [saved, save] = useState<Rating>(),
    [performance, score] = useState(""),
    [behaviour, rate] = useState(""),
    [comments, note] = useState(""),
    [message, tell] = useState("");
  const list = useHiringRead(
      ["ratings", viewer.id, worker, page, size],
      () => records.ratings(worker, page, size),
      !!worker && read,
    ),
    history = useHiringRead(
      ["rating-audit", viewer.id, audit],
      () => records.history(audit),
      !!audit && read,
    ),
    action = useHiringAction();
  function open(r: Rating | null) {
    edit(r);
    score(r ? String(r.performance_score) : "");
    rate(r ? String(r.behaviour_score) : "");
    note(r?.comments || "");
    tell("");
  }
  const rows = read
    ? list.isError
      ? []
      : list.data?.items || []
    : saved
      ? [saved]
      : [];
  const mine = rows.find(
    (r) =>
      r.assignment_record_id === assignment && r.rated_by_user_id === viewer.id,
  );
  const delta: Record<string, unknown> = {};
  if (!editing || Number(performance) !== editing.performance_score)
    delta.performance_score = Number(performance);
  if (!editing || Number(behaviour) !== editing.behaviour_score)
    delta.behaviour_score = Number(behaviour);
  if (comments !== (editing?.comments || "")) delta.comments = comments || null;
  async function submit() {
    try {
      const r = editing
        ? await records.editRating(editing.id, {
            ...delta,
            row_version: editing.row_version,
          })
        : await records.createRating(assignment, delta);
      save(r);
      edit(undefined);
      tell(say("Assessment saved.", "تم حفظ التقييم."));
    } catch (e) {
      if (
        read &&
        ([0, 409].includes(apiError(e).status) || apiError(e).status >= 500)
      ) {
        const current = await findAssessment(worker, (r) =>
          editing
            ? r.id === editing.id
            : r.assignment_record_id === assignment &&
              r.rated_by_user_id === viewer.id,
        );
        if (current) {
          if (editing) {
            if (!("performance_score" in delta))
              score(String(current.performance_score));
            if (!("behaviour_score" in delta))
              rate(String(current.behaviour_score));
            if (!("comments" in delta)) note(current.comments || "");
          }
          edit(current);
          save(current);
          tell(
            say(
              "Review the saved assessment before applying your changes.",
              "راجع التقييم المحفوظ قبل تطبيق التغييرات.",
            ) +
              " " +
              current.performance_score +
              " / " +
              current.behaviour_score +
              " · " +
              (current.comments || "—"),
          );
          return;
        }
      }
      throw e;
    }
  }
  return (
    <section className="staff-directory-body forms-stack forms-workspace">
      {context?.back && <Link to={context.back}>← {say("Back", "رجوع")}</Link>}
      {!worker ? (
        <>
          <p>
            {say(
              "Open a worker from an event roster or applicant record to see their assessments.",
              "افتح العامل من جدول الفعالية أو سجل المتقدم لعرض تقييماته.",
            )}
          </p>
          {viewer.permissions.includes("assignment.manage") && (
            <Link to="/admin/assignments">
              {say("Event rosters", "جداول الفعاليات")}
            </Link>
          )}
          {viewer.permissions.includes("application.review") && (
            <Link to="/admin/applications">
              {say("Applicants", "المتقدمون")}
            </Link>
          )}
        </>
      ) : (
        <>
          <h2>
            {local(context?.person?.en, context?.person?.ar) ||
              say("Private assessments", "التقييمات الخاصة")}
          </h2>
          {context?.job && (
            <>
              <strong>{local(context.job.en, context.job.ar)}</strong>
              <p>
                {context.periods
                  .map(
                    ([start, end]: [string, string]) =>
                      when(start, context.zone) +
                      " – " +
                      when(end, context.zone),
                  )
                  .join(" · ")}{" "}
                · {context.zone}
              </p>
            </>
          )}
          {assignment &&
            context?.confirmed &&
            write &&
            editing === undefined && (
              <Button onClick={() => open(mine || null)}>
                {mine
                  ? say("Edit my assessment", "تعديل تقييمي")
                  : say("Record assessment", "تسجيل تقييم")}
              </Button>
            )}
          {editing !== undefined && write && (
            <form
              className="forms-stack"
              onSubmit={(e) => {
                e.preventDefault();
                void action.run(submit);
              }}
            >
              {(
                [
                  [say("Performance", "الأداء"), performance, score],
                  [say("Behaviour", "السلوك"), behaviour, rate],
                ] as const
              ).map(([label, value, change]) => (
                <Select
                  key={label}
                  label={label}
                  value={value}
                  onValueChange={change}
                >
                  <option value="">—</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={String(n)}>
                      {String(n)}
                    </option>
                  ))}
                </Select>
              ))}
              <label>
                {say("Private remarks", "ملاحظات خاصة")}
                <textarea
                  maxLength={4000}
                  value={comments}
                  onChange={(e) => note(e.target.value)}
                />
              </label>
              <Button
                type="submit"
                disabled={
                  action.busy ||
                  !performance ||
                  !behaviour ||
                  !Object.keys(delta).length
                }
              >
                {say("Save assessment", "حفظ التقييم")}
              </Button>
              <button type="button" onClick={() => edit(undefined)}>
                {say("Cancel", "إلغاء")}
              </button>
            </form>
          )}
          {message && <p role="status">{message}</p>}
          {action.error && <p role="alert">{action.error}</p>}
          {read &&
          list.error &&
          [403, 404].includes(apiError(list.error).status) ? (
            <p role="alert">
              {apiError(list.error).status === 403
                ? say(
                    "Access to assessments is restricted.",
                    "الوصول إلى التقييمات مقيد.",
                  )
                : say(
                    "This worker record is unavailable.",
                    "سجل العامل غير متاح.",
                  )}
            </p>
          ) : read && (list.isError || !list.data) ? (
            <ReadState error={list.error} retry={list.refetch} />
          ) : read && !rows.length ? (
            <p>{say("No prior assessments", "لا توجد تقييمات سابقة")}</p>
          ) : null}
          {rows.map((r) => (
            <article className="opportunity-card forms-stack" key={r.id}>
              <h3>{local(r.title_en, r.title_ar)}</h3>
              <p>
                {r.assessor_email || "—"} · {when(r.rated_at, "Asia/Riyadh")}{" "}
                (Asia/Riyadh)
              </p>
              {r.periods.map((v, i) => (
                <span key={i}>
                  {when(v.starts_at, "Asia/Riyadh")} –{" "}
                  {when(v.ends_at, "Asia/Riyadh")}
                </span>
              ))}
              <strong>
                {say("Performance", "الأداء")} {r.performance_score}/5 ·{" "}
                {say("Behaviour", "السلوك")} {r.behaviour_score}/5
              </strong>
              <p>{r.comments}</p>
              <div className="forms-inline">
                {write && r.rated_by_user_id === viewer.id && (
                  <button onClick={() => open(r)}>
                    {say("Edit my assessment", "تعديل تقييمي")}
                  </button>
                )}
                {read && (
                  <button onClick={() => setAudit(audit === r.id ? "" : r.id)}>
                    {say("Change history", "سجل التغييرات")}
                  </button>
                )}
              </div>
              {read &&
                audit === r.id &&
                (history.data ? (
                  history.data.map((h, i) => (
                    <p key={i}>
                      {when(h.changed_at, "Asia/Riyadh")} ·{" "}
                      {h.actor_email || "—"} ·{" "}
                      {h.operation === "INSERT"
                        ? say("Created", "إنشاء")
                        : say("Updated", "تعديل")}{" "}
                      ·{" "}
                      {h.changed_fields
                        .map(
                          (f) =>
                            ({
                              performance_score: say("Performance", "الأداء"),
                              behaviour_score: say("Behaviour", "السلوك"),
                              comments: say("Remarks", "الملاحظات"),
                            })[f] || f,
                        )
                        .join(", ")}
                    </p>
                  ))
                ) : (
                  <ReadState error={history.error} retry={history.refetch} />
                ))}
            </article>
          ))}
          {read && list.data && (
            <footer className="staff-pagination">
              <div className="staff-page-summary">
                {list.data.items.length ? (page - 1) * size + 1 : 0}–
                {Math.min(page * size, list.data.pagination.total_items)} /{" "}
                {list.data.pagination.total_items}
                <Select
                  label={say("Rows per page", "عدد الصفوف")}
                  hideLabel
                  value={String(size)}
                  onValueChange={(v) => {
                    setSize(Number(v));
                    setPage(1);
                  }}
                >
                  {[2, 10, 25].map((n) => (
                    <option key={n} value={String(n)}>
                      {String(n)}
                    </option>
                  ))}
                </Select>
              </div>
              <AdminPagination
                page={page}
                pages={Math.max(1, list.data.pagination.total_pages)}
                onChange={setPage}
              />
            </footer>
          )}
        </>
      )}
    </section>
  );
}

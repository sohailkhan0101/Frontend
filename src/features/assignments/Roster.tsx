import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Button } from "../../components/ui/primitives";
import { Select } from "../../components/ui/Select";
import { AdminPagination } from "../admin/AdminPagination";
import { ReadState } from "../jobs/discoveryUi";
import {
  useHiringAction,
  useHiringRead,
  useHiringText,
} from "../applications/shared";
import { impact, operations, type Job, type Member } from "./data";
import { AssignmentAction, type Choice, type Receipt } from "./Action";
import type { AdminIdentity } from "../admin/access";
export function Roster({ viewer }: { viewer: AdminIdentity }) {
  const [p] = useSearchParams(),
    event = p.get("event"),
    history = p.get("history");
  return history ? (
    <History id={history} event={event} />
  ) : event ? (
    <EventRoster key={event} event={event} viewer={viewer} />
  ) : (
    <Events />
  );
}
function History({ id, event }: { id: string; event: string | null }) {
  const { say, local, when, status } = useHiringText(),
    q = useHiringRead(["booking-history", id], () => operations.history(id));
  return (
    <section className="staff-directory-body">
      <Link to={"?" + (event ? "event=" + event : "")}>
        {say("Back to roster", "العودة للجدول")}
      </Link>
      <h2>{say("Assignment history", "سجل التكليف")}</h2>
      {q.isError || !q.data ? (
        <ReadState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <table className="staff-table">
          <thead>
            <tr>
              {[
                say("When", "الوقت"),
                say("Shift", "الوردية"),
                say("Change", "التغيير"),
                say("Changed by", "بواسطة"),
                say("Reason", "السبب"),
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {q.data.map((h, i) => (
              <tr key={i}>
                <td>{when(h.changed_at, "Asia/Riyadh")}</td>
                <td>
                  {local(h.shift_name_en, h.shift_name_ar) ||
                    say("Entire booking", "التكليف بالكامل")}
                </td>
                <td>
                  {h.from_status && status(h.from_status) + " → "}
                  {status(h.to_status)}
                </td>
                <td>{h.changed_by_email || "—"}</td>
                <td>{h.reason || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
function Events() {
  const { say, local } = useHiringText(),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [size, setSize] = useState(10),
    q = useHiringRead(["roster-events", page, search, size], () =>
      operations.events(page, search, size),
    );
  return (
    <section className="admin-staff">
      <div className="staff-tools">
        <label className="staff-search">
          <input
            type="search"
            aria-label={say("Search events", "ابحث عن فعاليات")}
            placeholder={say("Search events", "ابحث عن فعاليات")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>
      <div className="staff-directory-body">
        {q.isError || !q.data ? (
          <ReadState error={q.error} retry={() => void q.refetch()} />
        ) : (
          <table className="staff-table">
            <thead>
              <tr>
                <th>{say("Event", "الفعالية")}</th>
                <th>{say("Actions", "الإجراءات")}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((e) => (
                <tr key={e.id}>
                  <td>{local(e.name_en, e.name_ar)}</td>
                  <td>
                    <Link to={"?event=" + e.id}>
                      {say("View roster", "عرض الجدول")}
                    </Link>
                  </td>
                </tr>
              ))}
              {!q.data.items.length && (
                <tr>
                  <td colSpan={2}>
                    {say("No events found.", "لا توجد فعاليات.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {q.data && (
        <footer className="staff-pagination">
          <div className="staff-page-summary">
            {say("Showing", "عرض")}{" "}
            {q.data.pagination.total_items ? (page - 1) * size + 1 : 0}–
            {Math.min(page * size, q.data.pagination.total_items)} /{" "}
            {q.data.pagination.total_items}
            <Select
              label={say("Rows per page", "عدد الصفوف")}
              hideLabel
              value={String(size)}
              onValueChange={(v) => {
                setSize(+v);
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
            pages={Math.max(1, q.data.pagination.total_pages)}
            onChange={setPage}
          />
        </footer>
      )}
    </section>
  );
}
function EventRoster({
  event,
  viewer,
}: {
  event: string;
  viewer: AdminIdentity;
}) {
  const { say, local, when, status } = useHiringText(),
    q = useHiringRead(["roster", event], () => operations.roster(event)),
    action = useHiringAction();
  const [choice, setChoice] = useState<Choice>(),
    [receipts, setReceipts] = useState<Record<string, Receipt>>({}),
    [notice, setNotice] = useState(""),
    [opening, setOpening] = useState(false);
  const location = useLocation(),
    navigate = useNavigate();
  const recent: { id: string; label: string }[] =
    location.state?.rosterHistory ?? [];
  const can = (p: string) => viewer.permissions.includes(p);
  async function open(
    kind: Choice["kind"],
    j: Job,
    m?: Member,
    occurrence?: string,
  ) {
    setOpening(true);
    setNotice("");
    try {
      const fresh = await q.refetch({ throwOnError: true }),
        job = fresh.data?.jobs.find((v) => v.job_id === j.job_id),
        member = job?.workers.find(
          (w) =>
            w.assignment_id === m?.assignment_id &&
            w.occurrence_id === m?.occurrence_id,
        );
      if (
        !job ||
        job.publication_status === "cancelled" ||
        (m && !member) ||
        (occurrence &&
          !job.occurrences.some(
            (o) =>
              o.job_shift_occurrence_id === occurrence &&
              o.status !== "cancelled",
          ))
      ) {
        setNotice(
          say(
            "The roster changed. Review the current bookings.",
            "تغير الجدول. راجع الحجوزات الحالية.",
          ),
        );
        return;
      }
      setChoice({ kind, job, member, occurrence });
    } catch {
      setNotice(say("Could not refresh the roster.", "تعذر تحديث الجدول."));
    } finally {
      setOpening(false);
    }
  }
  const history = (id: string) => (
    <Link to={"?event=" + event + "&history=" + id}>
      {say("Assignment history", "سجل التكليف")}
    </Link>
  );
  function people(j: Job, occurrence?: string) {
    return j.workers
      .filter((w) => (w.occurrence_id || undefined) === occurrence)
      .map((w) => (
        <div className="m11-member" key={w.assignment_id}>
          <strong>
            {local(w.full_name_en, w.full_name_ar) || say("Worker", "عامل")}
          </strong>{" "}
          · {status(w.status)}
          {w.profile_needs_review && (
            <span>{say("Profile needs review", "الملف يحتاج مراجعة")}</span>
          )}
          {w.role_needs_review && (
            <span>{say("Role needs review", "الدور يحتاج مراجعة")}</span>
          )}
          <div className="forms-inline">
            {history(w.assignment_id)}
            {(can("rating.read") ||
              (can("rating.write") && w.status === "assigned")) && (
              <Link
                to={
                  "/admin/assessments?" +
                  new URLSearchParams({
                    worker: w.worker_profile_id,
                    assignment: w.assignment_id,
                  })
                }
                state={{
                  back: location.pathname + location.search,
                  person: { en: w.full_name_en, ar: w.full_name_ar },
                  confirmed: w.status === "assigned",
                  job: { en: j.title_en, ar: j.title_ar },
                  zone: j.timezone,
                  periods:
                    j.schedule_mode === "shift_based"
                      ? j.occurrences
                          .filter(
                            (o) =>
                              o.status !== "cancelled" &&
                              j.workers.some(
                                (m) =>
                                  m.status === "assigned" &&
                                  m.assignment_id === w.assignment_id &&
                                  m.occurrence_id === o.job_shift_occurrence_id,
                              ),
                          )
                          .map((o) => [o.starts_at, o.ends_at])
                      : [[j.work_starts_at, j.work_ends_at]],
                }}
              >
                {say("Worker assessments", "تقييمات العامل")}
              </Link>
            )}
            {(w.profile_needs_review || w.role_needs_review) &&
              can("application.review") && (
                <Link
                  to={
                    "/admin/applications?job=" +
                    j.job_id +
                    "&applicant=" +
                    w.application_id
                  }
                >
                  {say("Review applicant", "مراجعة المتقدم")}
                </Link>
              )}
            {w.status === "assigned" && (
              <>
                <Button
                  variant="secondary"
                  disabled={opening || action.busy}
                  onClick={() => open("propose", j, w)}
                >
                  {say("Propose change", "اقتراح تغيير")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={opening || action.busy}
                  onClick={() => open("respond", j, w)}
                >
                  {say("Record response", "تسجيل الرد")}
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              disabled={opening || action.busy}
              onClick={() => open("release", j, w, occurrence)}
            >
              {say("Release worker", "تحرير العامل")}
            </Button>
          </div>
        </div>
      ));
  }
  const counts = (
    required: number | null,
    assigned: number,
    pending: number,
    available: number | null,
  ) =>
    [
      [say("Required", "المطلوب"), required ?? "—"],
      [say("Assigned", "المعينون"), assigned],
      [say("Pending", "قيد التأكيد"), pending],
      [say("Available", "المتاح"), available ?? "—"],
    ]
      .map(([k, v]) => k + " " + v)
      .join(" · ");
  return (
    <section className="staff-directory-body forms-stack">
      <Link to="/admin/assignments">
        {say("Back to events", "العودة إلى الفعاليات")}
      </Link>
      {action.error && <p role="alert">{action.error}</p>}
      {notice && <p role="status">{notice}</p>}
      {recent.length > 0 && (
        <div className="forms-inline">
          {recent.map((r) => (
            <Link key={r.id} to={"?event=" + event + "&history=" + r.id}>
              {say("Assignment history", "سجل التكليف")} · {r.label}
            </Link>
          ))}
        </div>
      )}
      {q.isError || !q.data ? (
        <ReadState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          <p>
            {say("Distinct confirmed workers", "عدد العاملين المؤكدين")}:{" "}
            {q.data.distinct_assigned_workers}
          </p>
          {!q.data.jobs.length && (
            <p>
              {say(
                "No job bookings for this event.",
                "لا توجد حجوزات لهذه الفعالية.",
              )}
            </p>
          )}
          {q.data.jobs.map((j) => (
            <article className="opportunity-card forms-stack" key={j.job_id}>
              <h2>{local(j.title_en, j.title_ar)}</h2>
              <p>
                {status(j.publication_status)} · {j.timezone}
              </p>
              <strong>
                {counts(
                  j.required_slots,
                  j.assigned_slots,
                  j.pending_slots,
                  j.available_slots,
                )}
              </strong>
              {j.schedule_mode !== "shift_based" && (
                <p>
                  {when(j.work_starts_at, j.timezone)} –{" "}
                  {when(j.work_ends_at, j.timezone)}
                </p>
              )}
              {people(j)}
              {j.occurrences.map((o) => (
                <section key={o.job_shift_occurrence_id} className="m11-shift">
                  <h3>{local(o.shift_name_en, o.shift_name_ar)}</h3>
                  <p>
                    {when(o.starts_at, j.timezone)} –{" "}
                    {when(o.ends_at, j.timezone)} · {status(o.status)}
                  </p>
                  <p>
                    {counts(
                      o.headcount_required,
                      o.assigned_count,
                      o.pending_count,
                      o.available_count,
                    )}
                  </p>
                  {people(j, o.job_shift_occurrence_id)}
                  {can("job.manage") &&
                    j.publication_status !== "cancelled" &&
                    o.status !== "cancelled" && (
                      <Button
                        variant="ghost"
                        disabled={opening || action.busy}
                        onClick={() =>
                          open(
                            "cancel",
                            j,
                            undefined,
                            o.job_shift_occurrence_id,
                          )
                        }
                      >
                        {say("Cancel this shift", "إلغاء هذه الوردية")}
                      </Button>
                    )}
                </section>
              ))}
              <div className="forms-inline">
                {can("application.review") && (
                  <Link
                    to={
                      "/admin/applications?job=" + j.job_id + "&status=reserve"
                    }
                  >
                    {say("Reserve applicants", "المتقدمون الاحتياطيون")}
                  </Link>
                )}
                {can("job.publish") && j.publication_status !== "cancelled" && (
                  <Button
                    variant="secondary"
                    disabled={opening || action.busy}
                    onClick={() => open("cancel", j)}
                  >
                    {say("Cancel job", "إلغاء الوظيفة")}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </>
      )}
      {choice && (
        <AssignmentAction
          choice={choice}
          receipt={receipts[choice.member?.assignment_id || ""]}
          canRecover={can("application.select")}
          busy={action.busy}
          close={() => setChoice(undefined)}
          remember={(r) =>
            setReceipts((prev) => ({
              ...prev,
              [choice.member!.assignment_id]: r,
            }))
          }
          perform={(fn) =>
            void action.run(async () => {
              try {
                await fn();
                setNotice(say("Roster updated.", "تم تحديث الجدول."));
                const ids = choice.member
                  ? [choice.member.assignment_id]
                  : impact(choice.job, choice.occurrence).map(
                      (a) => a.assignment_id,
                    );
                const changed = ids.map((id) => {
                  const w = choice.job.workers.find(
                    (w) => w.assignment_id === id,
                  )!;
                  return {
                    id,
                    label:
                      local(w.full_name_en, w.full_name_ar) ||
                      say("Worker", "عامل"),
                  };
                });
                navigate(location.pathname + location.search, {
                  replace: true,
                  state: {
                    ...location.state,
                    rosterHistory: [
                      ...changed,
                      ...recent.filter((r) => !ids.includes(r.id)),
                    ],
                  },
                });
              } finally {
                setChoice(undefined);
              }
            })
          }
        />
      )}
    </section>
  );
}

import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import type { AdminIdentity } from "../admin/access";
import { Select } from "../../components/ui/Select";
import { Button } from "../../components/ui/primitives";
import { discoveryApi } from "../../api/discovery.api";
import { ReadState } from "../jobs/discoveryUi";
import { DocumentPreview } from "../../components/forms/DocumentPreview";
import { reviewsApi } from "../reviews/data";
import { evaluate } from "../admin/forms/rules";
import { activeStages, hiring, type Applicant } from "./data";
import { useHiringRead, useHiringAction, useHiringText } from "./shared";

export function Staffing({ job }: { job: string }) {
  const q = useHiringRead(["staffing", job], () => hiring.staffing(job)),
    { say, local, when, status } = useHiringText();
  const posting = useHiringRead(["staffing-posting", job], () =>
    discoveryApi.job(job),
  );
  const breaks = new Map(
    posting.data?.shifts.flatMap((s) =>
      s.occurrences.map((o) => [o.id, o.break_minutes] as const),
    ),
  );
  if (!q.data || q.isError)
    return <ReadState error={q.error} retry={q.refetch} />;
  const s = q.data;
  return (
    <section className="tax-detail">
      <h2>{say("Staffing", "التغطية")}</h2>
      <dl>
        {[
          [say("Required", "المطلوب"), s.required_slots],
          [say("Pending", "محجوز"), s.pending_slots],
          [say("Assigned", "معين"), s.assigned_slots],
          [say("Available", "متاح"), s.available_slots],
          [
            say("Distinct workers", "عدد العاملين"),
            s.distinct_assigned_workers,
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {!!s.occurrences.length && (
        <table className="staff-table">
          <thead>
            <tr>
              {[
                say("Shift", "الوردية"),
                say("Local dates and times", "التاريخ والوقت المحلي"),
                say(
                  "Required / held / assigned / available",
                  "المطلوب / المحجوز / المعين / المتاح",
                ),
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.occurrences.map((o) => (
              <tr key={o.job_shift_occurrence_id}>
                <td>
                  {local(o.shift_name_en, o.shift_name_ar)} · {status(o.status)}
                </td>
                <td>
                  {when(o.starts_at, s.timezone)} –{" "}
                  {when(o.ends_at, s.timezone)}
                  {breaks.has(o.job_shift_occurrence_id) && (
                    <small>
                      {" "}
                      · {say("Break (min)", "الاستراحة (دقيقة)")}{" "}
                      {breaks.get(o.job_shift_occurrence_id)}
                    </small>
                  )}
                </td>
                <td>
                  {[
                    o.headcount_required,
                    o.pending_count,
                    o.assigned_count,
                    o.available_count,
                  ].join(" / ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function CandidateDetail({
  viewer,
  job,
  id,
  back,
}: {
  viewer: AdminIdentity;
  job: string;
  id: string;
  back: () => void;
}) {
  const { say, local, status, when, name } = useHiringText(),
    review = viewer.permissions.includes("application.review"),
    select = viewer.permissions.includes("application.select");
  const detail = useHiringRead(
      ["applicant", id],
      () => hiring.applicant(id),
      review,
    ),
    options = useHiringRead(["options"], hiring.options, review);
  const [returned, setReturned] = useState<Applicant>(),
    [panel, setPanel] = useState(""),
    [reason, setReason] = useState(""),
    [notes, setNotes] = useState(""),
    [choice, setChoice] = useState("shortlisted"),
    [priority, setPriority] = useState("1"),
    [dates, setDates] = useState<string[]>([]),
    [method, setMethod] = useState("phone_call"),
    [amount, setAmount] = useState(""),
    [basis, setBasis] = useState("");
  const [params, setParams] = useSearchParams(),
    [handoffError, setHandoffError] = useState(false);
  const supplied = Number(params.get("version"));
  const record = review ? detail.data : returned;
  const version =
    record?.row_version ??
    (!review && !handoffError && Number.isSafeInteger(supplied) && supplied > 0
      ? supplied
      : undefined);
  const handoff = new URL(window.location.href);
  if (record)
    handoff.search = new URLSearchParams({
      job,
      applicant: id,
      version: String(record.row_version),
    }).toString();

  const forms = useHiringRead(
      ["answers", id],
      () => hiring.forms(id),
      review && panel === "forms",
    ),
    history = useHiringRead(
      ["history", id],
      () => hiring.history(id),
      review && panel === "history",
    );
  const contact = useHiringRead(
      ["contact", id],
      () => hiring.contact(id),
      select && panel === "contact",
    ),
    staffing = useHiringRead(
      ["staffing", job],
      () => hiring.staffing(job),
      select,
    ),
    offers = useHiringRead(
      ["terms", id],
      () => hiring.confirmations(id),
      select,
    );
  const posting = useHiringRead(
    ["staffing-posting", job],
    () => discoveryApi.job(job),
    select,
  );
  const { pay } = useHiringText();
  const action = useHiringAction(),
    latest = offers.data?.[0],
    shiftBased = staffing.data?.schedule_mode === "shift_based";
  function save(
    type: "review" | "proposals" | "confirmation" | "select",
    fields: object,
  ) {
    if (!version || detail.isFetching || detail.isError) return;
    void action.run(async () => {
      let fresh: Applicant;
      try {
        fresh = await hiring.decision(id, type, {
          row_version: version,
          ...fields,
        });
      } catch (e) {
        if (!review) {
          setHandoffError(true);
          setReturned(undefined);
        }
        throw e;
      }
      setReturned(fresh);
      if (!review) {
        const next = new URLSearchParams(params);
        next.set("version", String(fresh.row_version));
        setParams(next, { replace: true });
      }
      setReason("");
      setDates([]);
      setPanel("");
    });
  }
  if (record && record.job_opportunity_id !== job) {
    const next = new URLSearchParams(params);
    next.set("job", record.job_opportunity_id);
    return <Navigate replace to={"?" + next} />;
  }
  const panels = [
    [review, "forms", say("Submitted answers", "الإجابات المقدمة")],
    [review, "history", say("Decision history", "سجل القرارات")],
    [select, "contact", say("Contact worker", "الاتصال بالعامل")],
  ] as const;
  return (
    <section className="tax-detail discovery-stack hiring-detail">
      <button className="text-link" onClick={back}>
        ← {say("Back to applicants", "العودة إلى المتقدمين")}
      </button>
      {review && (!record || detail.isError) && (
        <ReadState error={detail.error} retry={detail.refetch} />
      )}
      {record && (
        <>
          <h2>{local(record.full_name_en, record.full_name_ar)}</h2>
          {viewer.permissions.includes("rating.read") && (
            <Link
              to={
                "/admin/assessments?worker=" +
                encodeURIComponent(record.worker_profile_id)
              }
              state={{
                person: { en: record.full_name_en, ar: record.full_name_ar },
                back: "/admin/applications?" + params,
              }}
            >
              {say("Prior assessments", "تقييمات سابقة")}
            </Link>
          )}
          <p>
            {local(record.title_en, record.title_ar)} ·{" "}
            {local(record.role_name_en, record.role_name_ar)} ·{" "}
            {status(record.status)}
          </p>
          <p>
            {when(record.submitted_at, "Asia/Riyadh")} ·{" "}
            {say("Experience (years)", "سنوات الخبرة")}{" "}
            {record.experience_years ?? "—"}
          </p>
          <dl>
            {(["profile", "role"] as const).map((scope) => (
              <div key={scope}>
                <dt>
                  {scope === "role"
                    ? say("Role approval", "موافقة الدور")
                    : say("Profile approval", "موافقة الملف")}
                </dt>
                <dd>
                  {record[
                    scope === "role" ? "role_approved" : "profile_approved"
                  ]
                    ? say("Current", "سارية")
                    : say("Approval needed", "تتطلب الموافقة")}{" "}
                  {record[
                    scope === "role"
                      ? "role_review_request_id"
                      : "profile_review_request_id"
                  ] &&
                    viewer.permissions.includes(scope + ".review") && (
                      <Link
                        to={
                          "/admin/reviews?scope=" +
                          scope +
                          "&case=" +
                          record[
                            scope === "role"
                              ? "role_review_request_id"
                              : "profile_review_request_id"
                          ]
                        }
                      >
                        {say("Open review", "فتح المراجعة")}
                      </Link>
                    )}
                </dd>
              </div>
            ))}
          </dl>
          {record.internal_notes && (
            <p>
              {say("Internal notes", "ملاحظات داخلية")} ·{" "}
              {record.internal_notes}
            </p>
          )}
          {record.reserve_priority && (
            <p>
              {say("Reserve priority", "أولوية الاحتياط")} ·{" "}
              {record.reserve_priority}
            </p>
          )}
        </>
      )}
      {review && record && activeStages.includes(record.status) && (
        <button
          className="text-link"
          onClick={() =>
            void action.run(async () =>
              navigator.clipboard.writeText(handoff.href),
            )
          }
        >
          {say("Copy selection handoff link", "نسخ رابط تسليم التعيين")}
        </button>
      )}
      <nav className="discovery-links">
        {panels
          .filter((v) => v[0])
          .map(([, key, label]) => (
            <button
              className="text-link"
              key={key}
              onClick={() => setPanel(panel === key ? "" : key)}
            >
              {label}
            </button>
          ))}
      </nav>
      {panel === "forms" &&
        (forms.data ? (
          <>
            {!forms.data.length && (
              <p>{say("No forms submitted.", "لا توجد نماذج مقدمة.")}</p>
            )}
            {forms.data.map((f) => (
              <section key={f.response_id}>
                <h3>{local(f.blueprint.title_en, f.blueprint.title_ar)}</h3>
                {f.version_number && (
                  <p>
                    {say("Submitted edition", "إصدار النموذج عند التقديم")}{" "}
                    {f.version_number}
                  </p>
                )}
                {(
                  f.eligibility_feedback ??
                  evaluate(f.blueprint, f.answers).feedback
                ).map((rule) => (
                  <p key={rule.group}>
                    {local(rule.failure_message_en, rule.failure_message_ar)}
                  </p>
                ))}
                <dl>
                  {evaluate(f.blueprint, f.answers).visible.map((q) => {
                    const answer = f.answers[q.question_key],
                      values = Array.isArray(answer) ? answer : [answer];
                    return (
                      <div key={q.question_key}>
                        <dt>{local(q.text_en, q.text_ar)}</dt>
                        <dd>
                          {values.map((v, i) => {
                            const o = q.options.find((o) => o.option_key === v),
                              file =
                                typeof v === "string" ? f.files[v] : undefined;
                            return (
                              <span key={i}>
                                {i > 0 ? ", " : ""}
                                {file ? (
                                  <DocumentPreview
                                    showName
                                    name={file.original_filename}
                                    allowDownload={false}
                                    loadFile={() =>
                                      reviewsApi.formFile(
                                        f.response_id,
                                        String(v),
                                      )
                                    }
                                  />
                                ) : o ? (
                                  local(o.label_en, o.label_ar)
                                ) : typeof v === "boolean" ? (
                                  v ? (
                                    say("Yes", "نعم")
                                  ) : (
                                    say("No", "لا")
                                  )
                                ) : q.options.length ||
                                  q.question_type === "file" ? (
                                  "—"
                                ) : (
                                  String(v ?? "—")
                                )}
                              </span>
                            );
                          })}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </section>
            ))}
          </>
        ) : (
          <ReadState error={forms.error} retry={forms.refetch} />
        ))}
      {panel === "history" &&
        (history.data ? (
          history.data.map((h, i) => (
            <p key={i}>
              {when(h.changed_at, "Asia/Riyadh")} ·{" "}
              {h.from_status && status(h.from_status) + " → "}
              {status(h.to_status)} ·{" "}
              {h.changed_by_user_id === viewer.id
                ? say("You", "أنت")
                : h.changed_by_user_id
                  ? say("Staff member", "موظف")
                  : say("System", "النظام")}{" "}
              · {h.reason}
            </p>
          ))
        ) : (
          <ReadState error={history.error} retry={history.refetch} />
        ))}
      {panel === "contact" &&
        (contact.data ? (
          <p>
            {contact.data.email || "—"} ·{" "}
            <bdi>{contact.data.phone_e164 || "—"}</bdi>
          </p>
        ) : (
          <ReadState error={contact.error} retry={contact.refetch} />
        ))}
      {select && (
        <>
          <Staffing job={job} />
          <h3>{say("Proposals and confirmations", "العروض والتأكيدات")}</h3>
          {!offers.data ? (
            <ReadState error={offers.error} retry={offers.refetch} />
          ) : (
            offers.data.map((o) => (
              <section className="job-section-card" key={o.id}>
                <strong>
                  {say("Offer", "عرض")} {o.allocation_revision} ·{" "}
                  {status(o.status)}
                </strong>
                <p>
                  {o.terms_snapshot.pay_amount} {o.terms_snapshot.currency_code}{" "}
                  {status(o.terms_snapshot.pay_basis || "")} ·{" "}
                  {status(o.contact_method)}
                </p>
                <p>
                  {when(o.requested_at, o.terms_snapshot.timezone)}
                  {o.responded_at &&
                    " · " + when(o.responded_at, o.terms_snapshot.timezone)}
                </p>
                {o.terms_snapshot.periods.map((p) => (
                  <p key={p.starts_at}>
                    {when(p.starts_at, o.terms_snapshot.timezone)} –{" "}
                    {when(p.ends_at, o.terms_snapshot.timezone)}
                  </p>
                ))}
              </section>
            ))
          )}
          {!version && !review && (
            <p>
              {say(
                "A reviewer must provide the latest application version before a decision can be saved.",
                "يلزم الحصول على أحدث نسخة للطلب من المراجع قبل حفظ القرار.",
              )}
            </p>
          )}
        </>
      )}
      {version && (!record || activeStages.includes(record.status)) && (
        <fieldset
          disabled={action.busy || detail.isFetching || detail.isError}
          className="form-stack"
        >
          <label>
            {say("Decision reason (optional)", "سبب القرار (اختياري)")}
            <input value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {review && record && (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  record.status === "awaiting_confirmation" &&
                  !window.confirm(
                    say(
                      "Changing this decision can release held places. Continue?",
                      "قد يؤدي تغيير القرار إلى تحرير الأماكن المحجوزة. متابعة؟",
                    ),
                  )
                )
                  return;
                save("review", {
                  status: choice,
                  reason: reason || undefined,
                  internal_notes: notes || undefined,
                  ...(choice === "reserve" && priority
                    ? { reserve_priority: Number(priority) }
                    : {}),
                });
              }}
            >
              <Select
                label={say("Review decision", "قرار المراجعة")}
                value={choice}
                onValueChange={setChoice}
              >
                {options.data?.review_statuses.map((o) => (
                  <option key={o.code} value={o.code}>
                    {name(o)}
                  </option>
                ))}
              </Select>
              {choice === "reserve" && (
                <label>
                  {say("Reserve priority", "أولوية الاحتياط")}
                  <input
                    type="number"
                    min="1"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  />
                </label>
              )}
              <label>
                {say("Internal notes", "ملاحظات داخلية")}
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <Button type="submit" disabled={!options.data}>
                {say("Save review decision", "حفظ قرار المراجعة")}
              </Button>
            </form>
          )}
          {select && staffing.data && offers.data && (
            <>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  save("proposals", {
                    contact_method: method,
                    reason: reason || undefined,
                    ...(shiftBased ? { occurrence_ids: dates } : {}),
                    pay_amount: amount || undefined,
                    pay_basis: basis || undefined,
                  });
                }}
              >
                <h3>{say("Prepare proposal", "إعداد العرض")}</h3>
                {posting.data?.compensation && (
                  <p>
                    {say("Advertised pay", "الأجر المعلن")} ·{" "}
                    {pay(posting.data.compensation)}
                  </p>
                )}
                {staffing.data.occurrences
                  .filter((o) => o.status === "scheduled")
                  .map((o) => (
                    <label key={o.job_shift_occurrence_id}>
                      <input
                        type="checkbox"
                        checked={dates.includes(o.job_shift_occurrence_id)}
                        onChange={(e) =>
                          setDates(
                            e.target.checked
                              ? [...dates, o.job_shift_occurrence_id]
                              : dates.filter(
                                  (v) => v !== o.job_shift_occurrence_id,
                                ),
                          )
                        }
                      />
                      {local(o.shift_name_en, o.shift_name_ar)} ·{" "}
                      {when(o.starts_at, staffing.data!.timezone)} –{" "}
                      {when(o.ends_at, staffing.data!.timezone)}
                    </label>
                  ))}
                <Select
                  value={method}
                  onValueChange={setMethod}
                  label={say("Contact method", "طريقة التواصل")}
                >
                  {(
                    options.data?.contact_methods.map((o) => o.code) ?? [
                      "phone_call",
                      "video_call",
                    ]
                  ).map((v) => (
                    <option key={v} value={v}>
                      {status(v)}
                    </option>
                  ))}
                </Select>
                <label>
                  {say("Proposed pay", "الأجر المقترح")}
                  <input
                    type="number"
                    min="0"
                    step=".01"
                    placeholder={say("Advertised pay", "الأجر المعلن")}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </label>
                <Select
                  label={say("Pay basis", "أساس الأجر")}
                  value={basis}
                  onValueChange={setBasis}
                >
                  <option value="">
                    {say("Advertised basis", "الأساس المعلن")}
                  </option>
                  {[
                    "per_hour",
                    "per_shift",
                    "per_day",
                    "per_week",
                    "per_month",
                    "per_assignment",
                  ].map((v) => (
                    <option key={v} value={v}>
                      {status(v)}
                    </option>
                  ))}
                </Select>
                <Button type="submit" disabled={shiftBased && !dates.length}>
                  {say("Send proposal", "إرسال العرض")}
                </Button>
              </form>
              {(!record || record.status === "awaiting_confirmation") &&
                latest?.status === "pending" && (
                  <div className="discovery-links">
                    {(
                      options.data?.confirmation_outcomes.map(
                        (o) => o.code,
                      ) ?? ["accepted", "declined"]
                    ).map((v) => (
                      <Button
                        key={v}
                        onClick={() =>
                          save("confirmation", {
                            status: v,
                            reason: reason || undefined,
                          })
                        }
                      >
                        {v === "accepted"
                          ? say("Record acceptance", "تسجيل القبول")
                          : say("Record decline", "تسجيل الرفض")}
                      </Button>
                    ))}
                  </div>
                )}
              {(!record || record.status === "awaiting_confirmation") &&
                latest?.status === "accepted" && (
                  <Button
                    disabled={
                      !!record &&
                      (!record.profile_approved || !record.role_approved)
                    }
                    onClick={() =>
                      save("select", {
                        ...(shiftBased && {
                          occurrence_ids: latest.terms_snapshot.periods.map(
                            (p) => p.occurrence_id,
                          ),
                        }),
                        reason: reason || undefined,
                      })
                    }
                  >
                    {say(
                      "Finalize accepted selection",
                      "تأكيد التعيين وفق العرض المقبول",
                    )}
                  </Button>
                )}
            </>
          )}
        </fieldset>
      )}
      {action.error && <p role="alert">{action.error}</p>}
    </section>
  );
}

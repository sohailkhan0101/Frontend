import { useState } from "react";
import { Dialog, Button } from "../../components/ui/primitives";
import { Select } from "../../components/ui/Select";
import { useHiringText, useHiringRead } from "../applications/shared";
import { hiring } from "../applications/data";
import { ReadState } from "../jobs/discoveryUi";
import { operations, impact, type Job, type Member } from "./data";
export type Receipt = { id: string; version: number; terms: string };
export type Choice = {
  kind: "propose" | "respond" | "release" | "cancel";
  job: Job;
  member?: Member;
  occurrence?: string;
};
export function AssignmentAction({
  choice,
  receipt,
  canRecover,
  close,
  perform,
  remember,
  busy,
}: {
  choice: Choice;
  receipt?: Receipt;
  canRecover: boolean;
  close: () => void;
  perform: (fn: () => Promise<void>) => void;
  remember: (r: Receipt) => void;
  busy: boolean;
}) {
  const { job, member: m, kind, occurrence } = choice,
    { say, local, when, status } = useHiringText();
  const dates = (id: string | null | undefined) => {
    const o = job.occurrences.find((x) => x.job_shift_occurrence_id === id);
    return o
      ? [
          local(o.shift_name_en, o.shift_name_ar),
          when(o.starts_at, job.timezone),
          "–",
          when(o.ends_at, job.timezone),
        ].join(" ")
      : [
          when(job.work_starts_at, job.timezone),
          when(job.work_ends_at, job.timezone),
        ]
          .filter(Boolean)
          .join(" – ");
  };
  const rows = job.workers.filter((w) => w.assignment_id === m?.assignment_id),
    current = rows.flatMap((w) => (w.occurrence_id ? [w.occurrence_id] : []));
  const [desired, setDesired] = useState(current),
    [reason, setReason] = useState(""),
    [method, setMethod] = useState("phone_call"),
    [amount, setAmount] = useState(""),
    [basis, setBasis] = useState("per_shift"),
    [outcome, setOutcome] = useState<"accepted" | "declined">("accepted");
  const [scope, setScope] = useState(occurrence || "");
  const confirmations = useHiringRead(
    ["assignment-terms", m?.application_id, m?.row_version],
    () => hiring.confirmations(m!.application_id),
    kind === "respond" && canRecover,
  );
  const pending = confirmations.data
    ?.filter((x) => x.status === "pending")
    .sort((a, b) => b.allocation_revision - a.allocation_revision)[0];
  const known = receipt?.version === m?.row_version ? receipt : undefined;
  const confirmation = canRecover ? pending?.id : known?.id;
  const title =
    kind === "cancel"
      ? occurrence
        ? say("Cancel shift", "إلغاء الوردية")
        : say("Cancel job", "إلغاء الوظيفة")
      : kind === "release"
        ? say("Release worker", "تحرير العامل")
        : kind === "respond"
          ? say("Record response", "تسجيل الرد")
          : say("Propose change", "اقتراح تغيير");
  const provisional = m?.status === "pending_confirmation";
  const targets = impact(job, occurrence);
  const requiredReason = kind === "cancel" || kind === "release";
  const ready =
    (!requiredReason || !!reason.trim()) &&
    (kind !== "respond" || !!confirmation) &&
    (kind !== "propose" ||
      job.schedule_mode !== "shift_based" ||
      desired.length > 0);
  function submit() {
    if (!ready) return;
    perform(async () => {
      if (kind === "cancel")
        await operations.cancel(job, reason.trim(), occurrence);
      else if (m) {
        if (kind === "release")
          await operations.release(
            m.assignment_id,
            m.row_version,
            reason.trim(),
            scope || undefined,
          );
        if (kind === "respond" && confirmation)
          await operations.respond(m.assignment_id, confirmation, {
            row_version: m.row_version,
            status: outcome,
            reason: reason.trim() || undefined,
          });
        if (kind === "propose") {
          const r = await operations.propose(m.assignment_id, {
            row_version: m.row_version,
            occurrence_ids: desired,
            contact_method: method,
            reason: reason.trim() || undefined,
            ...(amount ? { pay_amount: amount, pay_basis: basis } : {}),
          });
          remember({
            id: r.confirmation_id,
            version: r.row_version,
            terms: [
              ...(desired.length ? desired.map(dates) : [dates(null)]),
              amount
                ? amount + " · " + status(basis)
                : say("Existing pay retained", "يبقى الأجر المتفق عليه"),
            ].join("\n"),
          });
        }
      }
    });
  }
  return (
    <Dialog
      open
      title={title}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="forms-stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <strong>
          {local(job.title_en, job.title_ar)}{" "}
          {m && " · " + local(m.full_name_en, m.full_name_ar)}
        </strong>
        {kind === "cancel" && (
          <>
            <p>
              {occurrence
                ? dates(occurrence)
                : say("All dates on this job", "جميع تواريخ هذه الوظيفة")}
            </p>
            <h3>{say("Affected bookings", "التكليفات المتأثرة")}</h3>
            {!targets.length && (
              <p>
                {say(
                  "No active bookings in this scope.",
                  "لا توجد تكليفات نشطة في هذا النطاق.",
                )}
              </p>
            )}
            <ul>
              {job.workers
                .filter(
                  (w) =>
                    targets.some((a) => a.assignment_id === w.assignment_id) &&
                    (!occurrence ||
                      w.occurrence_id === occurrence ||
                      w.status === "pending_confirmation"),
                )
                .map((w, i) => (
                  <li key={i}>
                    {local(w.full_name_en, w.full_name_ar)} · {status(w.status)}{" "}
                    · {dates(w.occurrence_id)}
                  </li>
                ))}
            </ul>
            <p>
              {say(
                "All dates of an affected provisional offer will be released.",
                "سيتم تحرير جميع تواريخ أي عرض مؤقت متأثر.",
              )}
            </p>
          </>
        )}
        {kind === "release" && (
          <>
            <Select
              label={say("Release scope", "نطاق التحرير")}
              value={scope}
              onValueChange={setScope}
            >
              <option value="">
                {say("Entire booking", "التكليف بالكامل")}
              </option>
              {current.map((id) => (
                <option key={id} value={id}>
                  {dates(id)}
                </option>
              ))}
            </Select>
            <strong>{say("Dates to release", "التواريخ المحررة")}</strong>
            <ul>
              {rows
                .filter(
                  (w) => provisional || !scope || w.occurrence_id === scope,
                )
                .map((w, i) => (
                  <li key={i}>{dates(w.occurrence_id)}</li>
                ))}
            </ul>
            {provisional ? (
              <p>
                {say(
                  "All holds for this offer will be released and the application returns to review.",
                  "ستحرر جميع حجوزات العرض المؤقت ويعود الطلب للمراجعة.",
                )}
              </p>
            ) : (
              scope && (
                <p>
                  {say("Dates retained", "التواريخ المتبقية")}:{" "}
                  {current
                    .filter((id) => id !== scope)
                    .map(dates)
                    .join(" · ") || "—"}
                </p>
              )
            )}
          </>
        )}
        {kind === "propose" && (
          <>
            <p>
              {say("Currently confirmed", "المؤكد حالياً")}:{" "}
              {rows.map((w) => dates(w.occurrence_id)).join(" · ")}
            </p>
            {job.schedule_mode === "shift_based" && (
              <fieldset>
                <legend>
                  {say("Desired final dates", "التواريخ النهائية المطلوبة")}
                </legend>
                {job.occurrences
                  .filter((o) => o.status !== "cancelled")
                  .map((o) => (
                    <label
                      className="forms-check"
                      key={o.job_shift_occurrence_id}
                    >
                      <input
                        type="checkbox"
                        checked={desired.includes(o.job_shift_occurrence_id)}
                        onChange={(e) =>
                          setDesired(
                            e.target.checked
                              ? [...desired, o.job_shift_occurrence_id]
                              : desired.filter(
                                  (v) => v !== o.job_shift_occurrence_id,
                                ),
                          )
                        }
                      />
                      {dates(o.job_shift_occurrence_id)}
                    </label>
                  ))}
              </fieldset>
            )}
            <Select
              label={say("Contact method", "وسيلة التواصل")}
              value={method}
              onValueChange={setMethod}
            >
              {["phone_call", "video_call"].map((v) => (
                <option key={v} value={v}>
                  {status(v)}
                </option>
              ))}
            </Select>
            <label>
              {say("Revised pay (optional)", "الأجر المعدل (اختياري)")}
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {amount && (
              <Select
                label={say("Pay basis", "أساس الأجر")}
                value={basis}
                onValueChange={setBasis}
              >
                {[
                  "per_hour",
                  "per_day",
                  "per_shift",
                  "per_week",
                  "per_month",
                  "per_assignment",
                ].map((v) => (
                  <option key={v} value={v}>
                    {status(v)}
                  </option>
                ))}
              </Select>
            )}
          </>
        )}
        {kind === "respond" && (
          <>
            {canRecover &&
            (confirmations.isPending || confirmations.isError) ? (
              <ReadState
                error={confirmations.error}
                retry={() => void confirmations.refetch()}
              />
            ) : pending ? (
              <>
                <p>
                  {pending.terms_snapshot.pay_amount}{" "}
                  {pending.terms_snapshot.currency_code}{" "}
                  {pending.terms_snapshot.pay_basis &&
                    status(pending.terms_snapshot.pay_basis)}
                </p>
                <ul>
                  {pending.terms_snapshot.periods.map((p) => (
                    <li key={p.starts_at}>
                      {when(p.starts_at, pending.terms_snapshot.timezone)} –{" "}
                      {when(p.ends_at, pending.terms_snapshot.timezone)}
                    </li>
                  ))}
                </ul>
              </>
            ) : known ? (
              <p style={{ whiteSpace: "pre-line" }}>{known.terms}</p>
            ) : (
              <p>
                {canRecover
                  ? say("No pending revision.", "لا يوجد تعديل معلق.")
                  : say(
                      "Ask a colleague with confirmation access to recover the terms, or make a new proposal.",
                      "اطلب من زميل مخول استعادة الشروط أو أنشئ اقتراحاً جديداً.",
                    )}
              </p>
            )}
            <Select
              label={say("Worker response", "رد العامل")}
              value={outcome}
              onValueChange={(v) =>
                setOutcome(v === "accepted" ? "accepted" : "declined")
              }
            >
              {["accepted", "declined"].map((v) => (
                <option key={v} value={v}>
                  {status(v)}
                </option>
              ))}
            </Select>
          </>
        )}
        <label>
          {say("Reason", "السبب")}
          <textarea
            maxLength={4000}
            value={reason}
            required={requiredReason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={busy || !ready}>
          {title}
        </Button>
      </form>
    </Dialog>
  );
}

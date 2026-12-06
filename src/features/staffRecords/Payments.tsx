import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DocumentPreview } from "../../components/forms/DocumentPreview";
import { Button } from "../../components/ui/primitives";
import { Select } from "../../components/ui/Select";
import { AdminPagination } from "../admin/AdminPagination";
import type { AdminIdentity } from "../admin/access";
import {
  useHiringAction,
  useHiringRead,
  useHiringText,
} from "../applications/shared";
import { ReadState } from "../jobs/discoveryUi";
import { reviewsApi } from "../reviews/data";
import { records, validAmount, type Payment } from "./data";
import { apiError } from "../../api/client";

function WorkerSelect({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const { say, local, status } = useHiringText(),
    [search, set] = useState(""),
    q = useHiringRead(["finance-workers", search], () =>
      records.workers(search),
    );
  const [remember, keep] = useState<{ id: string; label: string }>();
  const choices = (q.data?.items || []).map((w) => ({
    id: w.id,
    label: [
      local(w.full_name_en, w.full_name_ar),
      w.payment_method && status(w.payment_method),
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  if (remember?.id === value && !choices.some((x) => x.id === value))
    choices.unshift(remember);
  return (
    <>
      <Select
        label={say("Worker", "العامل")}
        searchable
        onSearchChange={set}
        value={value}
        onValueChange={(v) => {
          keep(choices.find((x) => x.id === v));
          change(v);
        }}
      >
        <option value="">—</option>
        {choices.map((w) => (
          <option key={w.id} value={w.id}>
            {w.label}
          </option>
        ))}
      </Select>
      {q.isError && <ReadState error={q.error} retry={q.refetch} />}
    </>
  );
}
function FinancialEditor({
  viewer,
  payment,
  done,
  back,
}: {
  viewer: AdminIdentity;
  payment?: Payment;
  done: (p: Payment) => void;
  back: () => void;
}) {
  const { say, local, when, status } = useHiringText(),
    current = payment?.revisions.find(
      (r) => r.id === payment.current_revision_id,
    );
  const [base, setBase] = useState(current),
    [worker, setWorker] = useState(""),
    [job, setJob] = useState(""),
    [assignment, setAssignment] = useState(""),
    [shift, setShift] = useState(""),
    [bank, setBank] = useState(false);
  const [form, set] = useState({
      amount: base?.amount || "",
      currency_code: base?.currency_code || "",
      payment_date: base?.payment_date || "",
      payment_method: base?.payment_method || "",
      external_transaction_reference:
        base?.external_transaction_reference || "",
      notes: base?.notes || "",
    }),
    [reason, reasonSet] = useState(""),
    [review, confirm] = useState(false),
    [uncertain, reconcile] = useState(false);
  const work = useHiringRead(
      ["finance-work", worker],
      () => records.work(worker),
      !!worker,
    ),
    methods = useHiringRead(["payment-methods"], records.methods),
    currencies = useHiringRead(["payment-currencies"], records.currencies),
    accounts = useHiringRead(
      ["finance-bank", worker],
      () => reviewsApi.bank(worker),
      bank && !!worker && viewer.permissions.includes("bank.read"),
    ),
    action = useHiringAction();
  const rows = work.data || [],
    jobs = [...new Map(rows.map((r) => [r.job_opportunity_id, r])).values()],
    assignments = [
      ...new Set(
        rows
          .filter((r) => r.job_opportunity_id === job)
          .map((r) => r.assignment_record_id),
      ),
    ];
  const dates = (r: (typeof rows)[number]) =>
    [
      local(r.shift_name_en, r.shift_name_ar),
      when(r.starts_at, "Asia/Riyadh") + " – " + when(r.ends_at, "Asia/Riyadh"),
      status(r.status),
    ]
      .filter(Boolean)
      .join(" · ");
  const field = (k: keyof typeof form, v: string) => {
    set({ ...form, [k]: v });
    confirm(false);
  };
  const changed =
    !base ||
    Object.entries(form).some(([k, v]) =>
      k === "amount"
        ? Number(v) !== Number(base.amount)
        : v !== (base[k as keyof typeof form] || ""),
    );
  async function submit() {
    if (!review) {
      confirm(true);
      return;
    }
    const values = {
      ...form,
      notes: form.notes || null,
      external_transaction_reference:
        form.external_transaction_reference || null,
    };
    try {
      done(
        payment
          ? await records.correct(payment.id, {
              ...values,
              current_revision_id: base!.id,
              change_reason: reason.trim(),
            })
          : await records.create({
              ...values,
              worker_profile_id: worker,
              job_opportunity_id: job || undefined,
              assignment_record_id: assignment || undefined,
              assignment_shift_id: shift || undefined,
            }),
      );
    } catch (e) {
      confirm(false);
      const err = apiError(e);
      if (!err.status || err.status >= 500 || err.status === 409)
        reconcile(true);
      throw e;
    }
  }
  const [matchPage, setMatchPage] = useState(1);
  const [candidate, chooseCandidate] = useState("");
  const inspectId = payment?.id || candidate;
  const inspection = useHiringRead(
    ["reconciled-payment", inspectId],
    () => records.detail(inspectId),
    uncertain && !!inspectId,
  );
  const inspected = inspection.data,
    latest = inspected?.revisions.find(
      (r) => r.id === inspected.current_revision_id,
    );
  function compareCorrection() {
    if (!latest || !base) return;
    const merged = { ...form };
    for (const k of Object.keys(merged) as (keyof typeof form)[]) {
      if (merged[k] === (base[k] || "")) merged[k] = latest[k] || "";
    }
    set(merged);
    setBase(latest);
    reconcile(false);
    confirm(false);
  }
  const matches = useHiringRead(
    ["reconcile", worker, form.payment_date, matchPage],
    () =>
      records.ledger(
        {
          worker_profile_id: worker,
          date_from: form.payment_date,
          date_to: form.payment_date,
        },
        matchPage,
        10,
      ),
    uncertain && !payment,
  );
  return (
    <form
      className="staff-directory-body forms-stack forms-workspace"
      onSubmit={(e) => {
        e.preventDefault();
        void action.run(submit);
      }}
    >
      <button type="button" className="text-link" onClick={back}>
        ← {say("Back", "رجوع")}
      </button>
      <h2>
        {payment
          ? say("Correct payment", "تصحيح الدفعة")
          : say("Record external payment", "تسجيل دفعة خارجية")}
      </h2>
      <fieldset
        disabled={review || action.busy || uncertain}
        className="forms-stack"
      >
        {!payment && (
          <>
            <WorkerSelect
              value={worker}
              change={(v) => {
                setWorker(v);
                setJob("");
                setAssignment("");
                setShift("");
                setBank(false);
              }}
            />
            {worker && viewer.permissions.includes("bank.read") && (
              <button type="button" onClick={() => setBank(!bank)}>
                {say("View bank details", "عرض تفاصيل البنك")}
              </button>
            )}
            {bank &&
              viewer.permissions.includes("bank.read") &&
              (accounts.data ? (
                accounts.data.length ? (
                  accounts.data.map((a, i) => (
                    <p key={i}>
                      {a.bank_name} · {a.account_holder_name} ·{" "}
                      <bdi>{a.iban}</bdi> · {status(a.review_status)}{" "}
                      {a.is_current && say("Current", "الحالي")}
                    </p>
                  ))
                ) : (
                  <p>{say("No bank accounts", "لا توجد حسابات بنكية")}</p>
                )
              ) : (
                <ReadState error={accounts.error} retry={accounts.refetch} />
              ))}
            {worker &&
              (work.isError ? (
                <ReadState error={work.error} retry={work.refetch} />
              ) : work.data && !rows.length ? (
                <p>
                  {say("No linked work available", "لا توجد تكليفات مرتبطة")}
                </p>
              ) : (
                <Select
                  label={say("Link to job", "ربط بوظيفة")}
                  value={job}
                  onValueChange={(v) => {
                    setJob(v);
                    setAssignment("");
                    setShift("");
                  }}
                >
                  <option value="">{say("Worker only", "العامل فقط")}</option>
                  {jobs.map((r) => (
                    <option
                      key={r.job_opportunity_id}
                      value={r.job_opportunity_id}
                    >
                      {local(r.title_en, r.title_ar)}
                    </option>
                  ))}
                </Select>
              ))}
            {job && (
              <Select
                label={say("Assignment", "التكليف")}
                value={assignment}
                onValueChange={(v) => {
                  setAssignment(v);
                  setShift("");
                }}
              >
                <option value="">{say("Whole job", "كامل الوظيفة")}</option>
                {assignments.map((a) => (
                  <option key={a} value={a}>
                    {rows
                      .filter((r) => r.assignment_record_id === a)
                      .map(dates)
                      .join(" / ")}
                  </option>
                ))}
              </Select>
            )}
            {assignment && (
              <Select
                label={say(
                  "Dated shift · Asia/Riyadh",
                  "الوردية · توقيت الرياض",
                )}
                value={shift}
                onValueChange={setShift}
              >
                <option value="">
                  {say("Whole assignment", "كامل التكليف")}
                </option>
                {rows
                  .filter(
                    (r) =>
                      r.assignment_record_id === assignment &&
                      r.assignment_shift_id,
                  )
                  .map((r) => (
                    <option
                      key={r.assignment_shift_id}
                      value={r.assignment_shift_id!}
                    >
                      {dates(r)}
                    </option>
                  ))}
              </Select>
            )}
          </>
        )}
        <label>
          {say("Amount", "المبلغ")}
          <input
            required
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => field("amount", e.target.value)}
          />
        </label>
        {(
          [
            [say("Currency", "العملة"), "currency_code", currencies],
            [
              say("Actual payment method", "طريقة الدفع الفعلية"),
              "payment_method",
              methods,
            ],
          ] as const
        ).map(([label, k, q]) => (
          <div key={k}>
            <Select
              label={label}
              value={form[k]}
              onValueChange={(v) => field(k, v)}
            >
              <option value="">—</option>
              {q.data?.map((c) => (
                <option key={c.code} value={c.code}>
                  {k === "currency_code" ? c.code : local(c.name_en, c.name_ar)}
                </option>
              ))}
            </Select>
            {q.isError && <ReadState error={q.error} retry={q.refetch} />}
          </div>
        ))}
        {(
          [
            [say("Payment date", "تاريخ الدفع"), "payment_date"],
            [
              say("External reference", "مرجع المعاملة"),
              "external_transaction_reference",
            ],
            [say("Notes", "ملاحظات"), "notes"],
          ] as const
        ).map(([label, k]) => (
          <label key={k}>
            {label}
            <input
              type={k === "payment_date" ? "date" : "text"}
              maxLength={
                k === "external_transaction_reference"
                  ? 500
                  : k === "notes"
                    ? 4000
                    : undefined
              }
              required={k === "payment_date"}
              value={form[k]}
              onChange={(e) => field(k, e.target.value)}
            />
          </label>
        ))}
        {payment && (
          <label>
            {say("Correction reason", "سبب التصحيح")}
            <textarea
              maxLength={2000}
              required
              value={reason}
              onChange={(e) => reasonSet(e.target.value)}
            />
          </label>
        )}
      </fieldset>
      {action.error && <p role="alert">{action.error}</p>}
      {uncertain ? (
        <>
          <p>
            {say(
              "Check the saved ledger and revisions before another submission.",
              "تحقق من السجل والمراجعات قبل إعادة الإرسال.",
            )}
          </p>
          {matches.data?.items.map((r) => (
            <button
              type="button"
              key={r.id}
              onClick={() => chooseCandidate(r.id)}
            >
              {r.amount} {r.currency_code} · {status(r.payment_method)} ·{" "}
              {local(r.title_en, r.title_ar)}
            </button>
          ))}
          {inspectId &&
            (inspection.isError || !inspected || !latest ? (
              <ReadState error={inspection.error} retry={inspection.refetch} />
            ) : (
              <article className="opportunity-card forms-stack">
                <strong>
                  {local(inspected.full_name_en, inspected.full_name_ar)} ·{" "}
                  {latest.amount} {latest.currency_code}
                </strong>
                <p>
                  {local(inspected.title_en, inspected.title_ar)}{" "}
                  {when(inspected.shift_starts_at, "Asia/Riyadh")} ·{" "}
                  {latest.payment_date} · {status(latest.payment_method)} ·{" "}
                  {status(inspected.status)}
                </p>
                <p>
                  {latest.external_transaction_reference} {latest.notes}
                </p>
                <button type="button" onClick={() => done(inspected)}>
                  {say("Open saved payment", "فتح الدفعة المحفوظة")}
                </button>
                {payment && inspected.status === "recorded" && (
                  <button type="button" onClick={compareCorrection}>
                    {say(
                      "Review changes against this revision",
                      "مراجعة التغييرات مع هذه النسخة",
                    )}
                  </button>
                )}
              </article>
            ))}
          {matches.isError && (
            <ReadState error={matches.error} retry={matches.refetch} />
          )}{" "}
          {matches.data && (
            <AdminPagination
              page={matchPage}
              pages={Math.max(1, matches.data.pagination.total_pages)}
              onChange={setMatchPage}
            />
          )}
          <button type="button" onClick={back}>
            {say("Return to saved records", "العودة للسجلات")}
          </button>
        </>
      ) : (
        <>
          {review && (
            <button type="button" onClick={() => confirm(false)}>
              {say("Edit values", "تعديل القيم")}
            </button>
          )}
          <Button
            type="submit"
            disabled={
              action.busy ||
              !validAmount(form.amount) ||
              !form.currency_code ||
              !form.payment_method ||
              !form.payment_date ||
              (!payment && !worker) ||
              (!!payment && (!changed || !reason.trim()))
            }
          >
            {review
              ? say("Confirm and save", "تأكيد وحفظ")
              : say("Review payment", "مراجعة الدفعة")}
          </Button>
        </>
      )}
    </form>
  );
}
function openFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = blob instanceof File ? blob.name : name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function PaymentDetail({
  viewer,
  id,
  back,
}: {
  viewer: AdminIdentity;
  id: string;
  back: () => void;
}) {
  const q = useHiringRead(["payment", id, viewer.id], () => records.detail(id)),
    { say, local, when, status } = useHiringText(),
    action = useHiringAction(),
    [editor, edit] = useState<Payment>(),
    [voidBase, setVoid] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const p = q.data,
    record = viewer.permissions.includes("payment.record");
  if (q.isError || !p) return <ReadState error={q.error} retry={q.refetch} />;
  if (editor && record)
    return (
      <FinancialEditor
        viewer={viewer}
        payment={editor}
        back={() => edit(undefined)}
        done={() => {
          edit(undefined);
          void q.refetch();
        }}
      />
    );
  const current = p.revisions.find((r) => r.id === p.current_revision_id);
  return (
    <section className="staff-directory-body forms-stack forms-workspace">
      <button className="text-link" onClick={back}>
        ← {say("Payment records", "سجلات الدفع")}
      </button>
      <h2>
        {local(p.full_name_en, p.full_name_ar)} · {p.amount} {p.currency_code}
      </h2>
      <p>
        {local(p.title_en, p.title_ar) || say("Worker only", "العامل فقط")} ·{" "}
        {p.assignment_shift_id
          ? say("Dated shift", "وردية محددة")
          : p.assignment_record_id
            ? say("Whole assignment", "كامل التكليف")
            : p.job_opportunity_id
              ? say("Whole job", "كامل الوظيفة")
              : ""}{" "}
        · {status(p.status)}{" "}
        {p.shift_starts_at &&
          [
            when(p.shift_starts_at, "Asia/Riyadh"),
            when(p.shift_ends_at, "Asia/Riyadh"),
            "Asia/Riyadh",
          ].join(" – ")}{" "}
        · {current?.external_transaction_reference}
      </p>
      {action.error && <p role="alert">{action.error}</p>}
      {error && <p role="alert">{error}</p>}
      {p.status === "recorded" && (
        <div className="forms-inline">
          {record && (
            <Button onClick={() => edit(p)}>
              {say("Correct payment", "تصحيح الدفعة")}
            </Button>
          )}
          {viewer.permissions.includes("payment.void") && (
            <Button
              variant="secondary"
              onClick={() => {
                setVoid(p.current_revision_id);
                setReason("");
              }}
            >
              {say("Void record", "إبطال السجل")}
            </Button>
          )}
        </div>
      )}
      {voidBase &&
        viewer.permissions.includes("payment.void") &&
        p.status === "recorded" && (
          <form
            className="forms-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(async () => {
                try {
                  await records.void(id, {
                    current_revision_id: voidBase,
                    change_reason: reason.trim(),
                  });
                } finally {
                  setVoid("");
                  void q.refetch();
                }
              });
            }}
          >
            <label>
              {say("Reason for voiding this payment", "سبب إبطال الدفعة")}
              <textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={!reason.trim() || action.busy}>
              {say("Confirm void", "تأكيد الإبطال")}
            </Button>
            <button type="button" onClick={() => setVoid("")}>
              {say("Cancel", "إلغاء")}
            </button>
          </form>
        )}
      {[...p.revisions]
        .sort((a, b) => b.revision_number - a.revision_number)
        .map((r) => (
          <article className="opportunity-card forms-stack" key={r.id}>
            <h3>
              {say("Revision", "مراجعة")} {r.revision_number} ·{" "}
              {status(r.record_status)}
            </h3>
            <strong>
              {r.amount} {r.currency_code} · {status(r.payment_method)} ·{" "}
              {r.payment_date}
            </strong>
            <p>
              {r.recorded_by_email || "—"} ·{" "}
              {when(r.recorded_at, "Asia/Riyadh")} (Asia/Riyadh)
            </p>
            {[r.external_transaction_reference, r.notes, r.change_reason].map(
              (v, i) => v && <p key={i}>{v}</p>,
            )}
            {r.attachments.map((f) => (
              <div key={f.id} className="forms-inline">
                <span>
                  {f.original_filename} · {f.size_bytes} B
                </span>
                <button
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(async () =>
                      openFile(
                        await records.file(id, r.id, f.id, false),
                        f.original_filename,
                      ),
                    )
                  }
                >
                  {say("Download", "تنزيل")}
                </button>
                {["application/pdf", "image/jpeg", "image/png"].includes(
                  f.mime_type,
                ) && (
                  <DocumentPreview
                    name={f.original_filename}
                    loadFile={() => records.file(id, r.id, f.id, true)}
                  />
                )}
              </div>
            ))}
            {record &&
              r.id === p.current_revision_id &&
              p.status === "recorded" && (
                <label>
                  {say("Add receipt", "إرفاق إيصال")}
                  <input
                    type="file"
                    accept=".pdf,.docx,.jpg,.jpeg,.png"
                    disabled={action.busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setError("");
                      if (file.size > 921600) {
                        setError(
                          say(
                            "Receipt exceeds 900 KiB.",
                            "يتجاوز الإيصال ٩٠٠ كيلوبايت.",
                          ),
                        );
                        return;
                      }
                      void action.run(async () => {
                        try {
                          await records.upload(id, r.id, file);
                        } catch (err) {
                          const code = apiError(err).status;
                          if (code === 413 || code === 422)
                            setError(
                              code === 413
                                ? say(
                                    "Receipt exceeds the server size limit.",
                                    "يتجاوز الملف الحجم المسموح.",
                                  )
                                : say(
                                    "Invalid receipt content or format.",
                                    "تنسيق الملف أو محتواه غير صالح.",
                                  ),
                            );
                          else throw err;
                        } finally {
                          await q.refetch();
                        }
                      });
                    }}
                  />
                </label>
              )}
          </article>
        ))}
    </section>
  );
}
export function Payments({ viewer }: { viewer: AdminIdentity }) {
  const [params, setParams] = useSearchParams(),
    { say, local, status } = useHiringText(),
    action = useHiringAction();
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values))
      if (v) next.set(k, v);
      else next.delete(k);
    setParams(next);
  }
  const keys = [
      "worker_profile_id",
      "job_opportunity_id",
      "date_from",
      "date_to",
      "payment_method",
      "currency_code",
      "status",
    ],
    filters = Object.fromEntries(
      keys.filter((k) => params.get(k)).map((k) => [k, params.get(k)!]),
    ),
    page = Math.max(1, Math.floor(Number(params.get("page")) || 1)),
    size = Number(params.get("size")) || 10,
    id = params.get("payment"),
    create =
      params.get("new") === "1" &&
      viewer.permissions.includes("payment.record"),
    directory = !id && !create,
    invalidRange=!!(filters.date_from&&filters.date_to&&filters.date_from>filters.date_to);
  const ledger = useHiringRead(
    ["payment-ledger", viewer.id, filters, page, size],
    () => records.ledger(filters, page, size),
    directory&&!invalidRange,
  );
  const methods = useHiringRead(
      ["payment-methods"],
      records.methods,
      directory,
    ),
    work = useHiringRead(
      ["finance-work", filters.worker_profile_id],
      () => records.work(filters.worker_profile_id),
      directory && !!filters.worker_profile_id,
    );
  const jobs = new Map<string, string>();
  for (const r of [...(ledger.data?.items || []), ...(work.data || [])])
    if (r.job_opportunity_id)
      jobs.set(r.job_opportunity_id, local(r.title_en, r.title_ar));
  const filter = (k: string, v: string) =>
    change({
      [k]: v,
      page: "",
      ...(k === "worker_profile_id" ? { job_opportunity_id: "" } : {}),
    });
  if (create)
    return (
      <FinancialEditor
        viewer={viewer}
        back={() => change({ new: "" })}
        done={(p) => change({ new: "", payment: p.id })}
      />
    );
  if (id)
    return (
      <PaymentDetail
        key={id}
        viewer={viewer}
        id={id}
        back={() => change({ payment: "" })}
      />
    );
  return (
    <section className="admin-staff finance-ledger">
      <div className="staff-tools forms-inline">
        <WorkerSelect
          value={filters.worker_profile_id || ""}
          change={(v) => filter("worker_profile_id", v)}
        />
        <Select
          label={say("Job", "الوظيفة")}
          value={filters.job_opportunity_id || ""}
          onValueChange={(v) => filter("job_opportunity_id", v)}
        >
          <option value="">—</option>
          {[...jobs].map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
        {(["date_from", "date_to"] as const).map((k) => (
          <label key={k}>
            {k === "date_from"
              ? say("Paid from", "الدفع من")
              : say("Paid through", "الدفع حتى")}
            <input
              type="date"
              min={k === "date_to" ? filters.date_from : undefined}
              max={k === "date_from" ? filters.date_to : undefined}
              value={filters[k] || ""}
              onChange={(e) => filter(k, e.target.value)}
            />
          </label>
        ))}
        <Select
          label={say("Method", "طريقة الدفع")}
          value={filters.payment_method || ""}
          onValueChange={(v) => filter("payment_method", v)}
        >
          <option value="">—</option>
          {methods.data?.map((m) => (
            <option key={m.code} value={m.code}>
              {local(m.name_en, m.name_ar)}
            </option>
          ))}
        </Select>
        <label>
          {say("Currency", "العملة")}
          <input
            maxLength={3}
            placeholder="SAR"
            key={filters.currency_code || "all-currencies"}
            defaultValue={filters.currency_code || ""}
            onChange={(e) => {
              const code = e.target.value.toUpperCase();
              e.target.value = code;
              if (!code || /^[A-Z]{3}$/.test(code))
                filter("currency_code", code);
            }}
          />
        </label>
        <Select
          label={say("Status", "الحالة")}
          value={filters.status || ""}
          onValueChange={(v) => filter("status", v)}
        >
          <option value="">—</option>
          {["recorded", "voided"].map((s) => (
            <option key={s} value={s}>
              {status(s)}
            </option>
          ))}
        </Select>
        {viewer.permissions.includes("payment.record") && (
          <Button onClick={() => change({ new: "1" })}>
            {say("Record external payment", "تسجيل دفعة خارجية")}
          </Button>
        )}
        {viewer.permissions.includes("payment.export") &&
          ["csv", "xlsx"].map((f) => (
            <Button
              variant="secondary"
              key={f}
              disabled={action.busy||invalidRange}
              onClick={() =>
                void action.run(async () =>
                  openFile(await records.export(filters, f), "payments." + f),
                )
              }
            >
              {say("Export", "تصدير")} {f.toUpperCase()}
            </Button>
          ))}
      </div>
      {action.error && <p role="alert">{action.error}</p>}
      {invalidRange?<p role="alert">{say("End date must be on or after the start date.","يجب أن يكون تاريخ النهاية في تاريخ البداية أو بعده.")}</p>:ledger.isError || !ledger.data ? (
        <ReadState error={ledger.error} retry={ledger.refetch} />
      ) : (
        <>
          <div className="staff-directory-body">
            <table className="staff-table">
              <thead>
                <tr>
                  {[
                    say("Worker", "العامل"),
                    say("Job", "الوظيفة"),
                    say("Paid on", "تاريخ الدفع"),
                    say("Amount", "المبلغ"),
                    say("Method", "الطريقة"),
                    say("Status", "الحالة"),
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ledger.data.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button
                        className="text-link"
                        onClick={() => change({ payment: r.id })}
                      >
                        {local(r.full_name_en, r.full_name_ar)}
                      </button>
                    </td>
                    <td>{local(r.title_en, r.title_ar) || "—"}</td>
                    <td>{r.payment_date}</td>
                    <td>
                      {r.amount} {r.currency_code}
                    </td>
                    <td>{status(r.payment_method)}</td>
                    <td>{status(r.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!ledger.data.items.length && (
              <p>{say("No matching payments", "لا توجد دفعات مطابقة")}</p>
            )}
          </div>
          <footer className="staff-pagination">
            <div>
              {ledger.data.totals.map((t) => (
                <span key={t.currency_code}>
                  {t.total_amount} {t.currency_code} ({t.payment_count})　
                </span>
              ))}
              {say("Records", "السجلات")}{" "}
              {ledger.data.items.length ? (page - 1) * size + 1 : 0}–
              {Math.min(page * size, ledger.data.pagination.total_items)} /{" "}
              {ledger.data.pagination.total_items}
              <Select
                label={say("Rows per page", "عدد الصفوف")}
                value={String(size)}
                onValueChange={(v) => change({ size: v, page: "" })}
              >
                {[2, 10, 25, 50].map((n) => (
                  <option key={n} value={String(n)}>
                    {String(n)}
                  </option>
                ))}
              </Select>
            </div>
            <AdminPagination
              page={page}
              pages={Math.max(1, ledger.data.pagination.total_pages)}
              onChange={(v) => change({ page: String(v) })}
            />
          </footer>
        </>
      )}
    </section>
  );
}

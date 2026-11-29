import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authApi } from "../../api/auth.api";
import { Select } from "../../components/ui/Select";
import { Dialog } from "../../components/ui/primitives";
import { apiError } from "../../api/client";
import { ReviewSession } from "./ReviewSession";

import { usePreferences } from "../../stores/preferences";
import { taxonomyApi } from "../admin/taxonomy/api";
import { referenceDataApi } from "../../api/reference-data.api";
import {
  reviewsApi,
  word,
  statuses,
  type Scope,
  type QueueItem,
  type Decision,
  type AdminStore,
  type Review,
  type Correction,
} from "./data";
import { previewReviews } from "./preview";
import { obj, snapshot, type Field } from "./snapshot";
import "./reviews.css";

const t = (ar: boolean, en: string, arabic: string) => (ar ? arabic : en);
function problem(e: unknown, ar: boolean) {
  const status = apiError(e).status;
  if (status === 403)
    return t(
      ar,
      "You do not have permission for this action.",
      "لا تملك صلاحية تنفيذ هذا الإجراء.",
    );
  if (status === 401)
    return t(
      ar,
      "Sign in to access reviews.",
      "سجل الدخول للوصول إلى المراجعات.",
    );
  if (status === 409)
    return t(
      ar,
      "This review changed. Reload and check the latest submission before deciding.",
      "تغيّرت المراجعة. حدّث الصفحة وراجع أحدث نسخة قبل اتخاذ القرار.",
    );
  return t(
    ar,
    "Could not complete the request. Please try again.",
    "تعذّر إكمال الطلب. حاول مجدداً.",
  );
}
export function Reviews({ scope }: { scope: Scope }) {
  return (
    <ReviewSession>
      {(preview) => <Queue scope={scope} preview={preview} />}
    </ReviewSession>
  );
}
function Queue({ scope, preview }: { scope: Scope; preview: boolean }) {
  const store = preview ? previewReviews : reviewsApi;
  const { locale } = usePreferences(),
    ar = locale === "ar";
  const [params, setParams] = useState(new URLSearchParams());
  const [selected, select] = useState<QueueItem>();
  const search = params.get("search") || "",
    status = statuses.find((s) => s === params.get("status"));
  const limit = Number(params.get("limit")) || 10,
    offset = Math.max(0, Number(params.get("offset")) || 0);
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete("offset");
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  }
  const queue = useQuery({
    queryKey: ["queue", scope, search, status, limit, offset],
    queryFn: () =>
      store.queue({
        scope,
        search: search.trim() || undefined,
        status,
        limit,
        offset,
      }),
    enabled: !selected,
  });
  if (selected)
    return (
      <ReviewDetail
        store={store}
        row={selected}
        preview={preview}
        back={() => {
          select(undefined);
          void queue.refetch();
        }}
      />
    );
  const rows = queue.data ?? [];
  return (
    <>
      <header className="admin-staff-heading">
        <h1>
          {scope === "profile"
            ? t(ar, "Profile reviews", "مراجعات الملفات")
            : t(ar, "Role reviews", "مراجعات الأدوار")}
        </h1>
      </header>
      <section className="admin-staff review-directory">
        <div className="staff-tools">
          <label className="staff-search">
            <input
              type="search"
              maxLength={150}
              aria-label={t(ar, "Search workers", "بحث عن عامل")}
              placeholder={t(ar, "Search by worker name", "ابحث باسم العامل")}
              value={search}
              onChange={(e) => change({ search: e.target.value })}
            />
          </label>
          <Select
            label={t(ar, "Status", "الحالة")}
            hideLabel
            value={status || ""}
            onValueChange={(v) => change({ status: v })}
          >
            <option value="">{t(ar, "All statuses", "جميع الحالات")}</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {word(s, ar)}
              </option>
            ))}
          </Select>
        </div>
        <div className="staff-directory-body">
          <table className="staff-table">
            <thead>
              <tr>
                {[
                  t(ar, "Worker", "العامل"),
                  t(ar, "Reason", "السبب"),
                  t(ar, "Status", "الحالة"),
                  t(ar, "Handler", "المراجع"),
                  t(ar, "Submitted", "تاريخ التقديم"),
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button className="review-link" onClick={() => select(r)}>
                      {(ar ? r.full_name_ar : r.full_name_en) ||
                        r.full_name_en ||
                        r.full_name_ar ||
                        t(ar, "View review", "عرض المراجعة")}
                    </button>
                  </td>
                  <td>{word(r.request_reason, ar)}</td>
                  <td>{word(r.status, ar)}</td>
                  <td>
                    {r.assigned_to_user_id
                      ? t(ar, "Assigned", "تم الإسناد")
                      : t(ar, "Unassigned", "غير مسندة")}
                  </td>
                  <td>{new Date(r.submitted_at).toLocaleDateString(locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {queue.isError ? (
            <p role="alert">
              {problem(queue.error, ar)}{" "}
              <button onClick={() => void queue.refetch()}>
                {t(ar, "Retry", "إعادة المحاولة")}
              </button>
            </p>
          ) : queue.isLoading ? (
            <p>{t(ar, "Loading…", "جارٍ التحميل…")}</p>
          ) : (
            !rows.length && (
              <p>{t(ar, "No matching reviews.", "لا توجد مراجعات مطابقة.")}</p>
            )
          )}
        </div>
        <footer className="staff-pagination">
          <div className="staff-page-summary">
            <span>
              {t(ar, "Showing", "عرض")} {rows.length ? offset + 1 : 0}–
              {rows.length ? offset + rows.length : 0}
            </span>
            <Select
              label={t(ar, "Rows per page", "صفوف الصفحة")}
              hideLabel
              value={String(limit)}
              onValueChange={(v) => change({ limit: v })}
            >
              {[5, 10, 25, 50].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
            </Select>
          </div>
          <nav>
            <button
              disabled={!offset}
              onClick={() =>
                change({ offset: String(Math.max(0, offset - limit)) })
              }
            >
              {t(ar, "Previous", "السابق")}
            </button>
            <button
              disabled={rows.length < limit}
              onClick={() => change({ offset: String(offset + limit) })}
            >
              {t(ar, "Next", "التالي")}
            </button>
          </nav>
        </footer>
      </section>
    </>
  );
}

function ReviewDetail({
  store,
  row,
  preview,
  back,
}: {
  store: AdminStore;
  row: QueueItem;
  preview: boolean;
  back: () => void;
}) {
  const { locale } = usePreferences(),
    ar = locale === "ar";
  const [revision, setRevision] = useState<string>(),
    [view, setView] = useState<"full" | "changes">("full"),
    [event, setEvent] = useState<Decision>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [stale, setStale] = useState(false);
  const full = useQuery({
    queryKey: ["review", row.id, revision],
    queryFn: () => store.read(row.id, "full", revision),
    staleTime: Infinity,
  });
  const r = full.data;
  const diff = useQuery({
    queryKey: ["diff", row.id, r?.submission_id, r?.row_version],
    enabled: view === "changes" && !!r,
    queryFn: () => store.read(row.id, "changes", r!.submission_id),
  });
  const data = r?.submitted_details ?? {},
    role = obj(data.role),
    roleId = String(role.taxonomy_role_id || role.id || "");
  const roleName = useQuery({
    queryKey: ["role", roleId],
    enabled: !!roleId && !preview,
    queryFn: () => taxonomyApi.detail(roleId),
  });
  const nationality = obj(data.personal).nationality_id;
  const countries = useQuery({
    queryKey: ["countries"],
    enabled: !!nationality && !preview,
    queryFn: () => referenceDataApi.countries(),
  });
  const cities = useQuery({
    queryKey: ["city-names"],
    enabled: !preview && Array.isArray(obj(data.work_preferences).city_ids),
    queryFn: () => referenceDataApi.cities(undefined, undefined),
  });
  const names: Record<string, string> = {};
  cities.data?.cities.forEach((c) => {
    names[c.id] = (ar ? c.name_ar : c.name_en) || c.name_en;
  });
  if (roleName.data)
    names[roleId] = String(
      roleName.data.record[ar ? "name_ar" : "name_en"] ||
        roleName.data.record.name_en,
    );
  countries.data?.countries.forEach((c) => {
    names[c.id] =
      (ar ? c.nationality_name_ar : c.nationality_name_en) || c.name_en;
  });
  const fields = snapshot(data, ar, names);
  const preceding =
    r?.history
      .map((h) => h.review_worker_submission_id)
      .filter((id): id is string => !!id) ?? [];
  const submissions = [...new Set(preceding)];
  const currentIndex = submissions.indexOf(r?.submission_id || "");
  const previousId = currentIndex > 0 ? submissions[currentIndex - 1] : undefined;
  const older = useQuery({
    queryKey: ["previous-review", row.id, previousId],
    enabled:
      view === "changes" &&
      !!diff.data?.changes?.length &&
      !!r &&
      r.revision > 1 &&
      !!previousId &&
      previousId !== r.submission_id,
    queryFn: () => store.read(row.id, "full", previousId),
  });
  const priorFields = older.data?.submitted_details
    ? snapshot(older.data.submitted_details, ar, names)
    : [];
  const access = useQuery({
    queryKey: ["review-access"],
    enabled: !preview,
    queryFn: () => authApi.me(),
  });
  const [showBank, setShowBank] = useState(false);
  const bank = useQuery({
    queryKey: ["current-bank", row.worker_profile_id],
    enabled: showBank && !!access.data?.permissions.includes("bank.read"),
    queryFn: () => reviewsApi.bank(row.worker_profile_id),
  });

  const versionTitle = (n: number) => t(ar, "Submission ", "النسخة ") + n;
  async function download(f: Field) {
    if (!f.file || !r) return;
    try {
      const blob = f.file.response
        ? await store.formFile(f.file.response, f.file.id)
        : await store.document(row.id, f.file.id, r.submission_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = f.file.response ? f.value : f.title;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(problem(e, ar));
    }
  }
  async function decide(corrections?: Correction[]) {
    if (!r || !event || busy || stale || revision) return;
    setBusy(true);
    try {
      await store.decide(r.id, event, r, corrections);
      setEvent(undefined);
      setError("");
      const next = await full.refetch();
      setStale(!!next.error);
    } catch (e) {
      setError(problem(e, ar));
      setStale(true);
      setEvent(undefined);
    } finally {
      setBusy(false);
    }
  }
  const actions: Decision[] =
    r?.status === "pending_review"
      ? ["start"]
      : r?.status === "under_review"
        ? [
            "request-changes",
            ...(r.requires_resubmission ? [] : ["approve" as const]),
          ]
        : [];
  const title =
    (ar ? row.full_name_ar : row.full_name_en) ||
    row.full_name_en ||
    word(row.review_scope, ar);
  return (
    <>
      <header className="admin-staff-heading">
        <button className="review-link" onClick={back}>
          {t(ar, "Back to reviews", "العودة إلى المراجعات")}
        </button>
        <h1>{title}</h1>
        {r && (
          <p>
            {word(r.review_scope, ar)} · {word(r.status, ar)} ·{" "}
            {versionTitle(r.revision)} ·{" "}
            {new Date(r.submitted_at).toLocaleDateString(locale)} ·{" "}
            {r.assigned_to_user_id
              ? r.assigned_to_user_id === access.data?.id
                ? t(ar, "You", "أنت")
                : t(ar, "Assigned", "تم الإسناد")
              : t(ar, "Unassigned", "غير مسندة")}
          </p>
        )}
      </header>
      <div className="review-body">
        {full.isError && <p role="alert">{problem(full.error, ar)}</p>}
        {full.isPending && <p>{t(ar, "Loading…", "جارٍ التحميل…")}</p>}
        {(stale || full.isError) && (
          <button
            onClick={async () => {
              const next = await full.refetch();
              if (next.isSuccess) {
                setStale(false);
                setError("");
              }
            }}
          >
            {t(ar, "Reload latest", "تحميل أحدث نسخة")}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {r && (
          <>
            <div className="review-tools">
              <button
                aria-pressed={view === "full"}
                onClick={() => setView("full")}
              >
                {t(ar, "Full submission", "التقديم الكامل")}
              </button>
              <button
                aria-pressed={view === "changes"}
                onClick={() => setView("changes")}
              >
                {t(ar, "Changes only", "التغييرات فقط")}
              </button>
            </div>
            {revision && (
              <button
                onClick={() => {
                  setRevision(undefined);
                  setEvent(undefined);
                }}
              >
                {t(ar, "Return to latest submission", "العودة إلى أحدث نسخة")}
              </button>
            )}
            {r.requires_resubmission && (
              <p>
                {t(
                  ar,
                  "Updated evidence is required before approval.",
                  "يلزم تقديم أدلة محدثة قبل الموافقة.",
                )}
              </p>
            )}
            {view === "full" ? (
              [...new Set(fields.map((f) => f.group))].map((group) => (
                <section key={group}>
                  <h2>{group}</h2>
                  <dl className="review-fields">
                    {fields
                      .filter((f) => f.group === group)
                      .map((f, i) => (
                        <div key={f.key + i}>
                          <dt>{f.title}</dt>
                          <dd>
                            {f.file ? (
                              <button
                                className="review-link"
                                onClick={() => void download(f)}
                              >
                                {t(ar, "Download", "تنزيل")} · {f.value}
                              </button>
                            ) : (
                              f.value
                            )}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </section>
              ))
            ) : diff.isError ? (
              <p>{problem(diff.error, ar)}</p>
            ) : diff.isPending ? (
              <p>{t(ar, "Loading…", "جارٍ التحميل…")}</p>
            ) : !diff.data.changes?.length ? (
              <p>
                {diff.data.changes === null
                  ? t(
                      ar,
                      "No earlier submission to compare.",
                      "لا توجد نسخة سابقة للمقارنة.",
                    )
                  : t(ar, "No changes recorded.", "لا توجد تغييرات.")}
              </p>
            ) : (
              <ul>
                {diff.data.changes.map((d, i) => {
                  const f = fields.find((f) =>
                    f.changePaths.includes(d.path.join(".")),
                  );
                  const prior = priorFields.find((f) =>
                    f.changePaths.includes(d.path.join(".")),
                  );
                  return (
                    <li key={i}>
                      <strong>
                        {f?.title ||
                          prior?.title ||
                          t(ar, "Submitted field", "حقل مقدم")}
                      </strong>{" "}
                      ·{" "}
                      {(prior ?? f)?.format(d.before) ??
                        t(ar, "Previous value", "القيمة السابقة")}{" "}
                      →{" "}
                      {(f ?? prior)?.format(d.after) ??
                        t(ar, "Updated value", "قيمة محدثة")}
                    </li>
                  );
                })}
              </ul>
            )}
            {r.review_scope === "profile" &&
              access.data?.permissions.includes("bank.read") && (
                <section>
                  <button onClick={() => setShowBank(!showBank)}>
                    {t(
                      ar,
                      "Current bank accounts",
                      "الحسابات المصرفية الحالية",
                    )}
                  </button>
                  {showBank &&
                    (bank.isError ? (
                      <p role="alert">{problem(bank.error, ar)}</p>
                    ) : (
                      <ul>
                        {bank.data?.map((account, i) => (
                          <li key={i}>
                            {account.bank_name} · <bdi>{account.iban}</bdi> ·{" "}
                            {account.account_holder_name} ·{" "}
                            {word(account.review_status, ar)}{" "}
                            {account.is_current && t(ar, "(Current)", "(حالي)")}
                          </li>
                        ))}
                      </ul>
                    ))}
                </section>
              )}
            {!!r.corrections.length && (
              <section>
                <h2>{t(ar, "Correction instructions", "تعليمات التعديل")}</h2>
                <ul>
                  {r.corrections.map((c, i) => (
                    <li key={i}>
                      {fields.find((f) => f.key === c.field_key)?.title ||
                        t(ar, "Requested correction", "التعديل المطلوب")}{" "}
                      · {c.instruction}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h2>{t(ar, "Decision history", "سجل القرارات")}</h2>
              <ul>
                {r.history.map((h, i) => (
                  <li key={i}>
                    {word(h.action_type, ar)}
                    {h.to_status && h.to_status !== h.action_type
                      ? " · " + word(h.to_status, ar)
                      : ""}{" "}
                    · {new Date(h.occurred_at).toLocaleString(locale)}{" "}
                    {h.review_worker_submission_id &&
                      h.review_worker_submission_id !== r.submission_id && (
                        <button
                          className="review-link"
                          onClick={() => {
                            setRevision(h.review_worker_submission_id!);
                            setView("full");
                            setEvent(undefined);
                          }}
                        >
                          {t(ar, "View submission", "عرض النسخة")}
                        </button>
                      )}
                  </li>
                ))}
              </ul>
            </section>
            {!revision && !stale && !full.isError && (
              <div className="review-tools">
                {actions.map((a) => (
                  <button key={a} onClick={() => setEvent(a)}>
                    {word(a, ar)}
                  </button>
                ))}
              </div>
            )}
            {event && (
              <DecisionDialog
                key={r.submission_id + event}
                {...{ r, event, fields, ar, busy }}
                close={() => {
                  if (!busy) setEvent(undefined);
                }}
                submit={decide}
              />
            )}
          </>
        )}
      </div>
    </>
  );
}
function DecisionDialog({
  r,
  event,
  fields,
  ar,
  busy,
  close,
  submit,
}: {
  r: Review;
  event: Decision;
  fields: Field[];
  ar: boolean;
  busy: boolean;
  close: () => void;
  submit: (rows?: Correction[]) => void;
}) {
  const [items, setItems] = useState([{ key: "", instruction: "" }]);
  const targets = fields.filter((f) => f.key.length <= 160);
  return (
    <Dialog open onClose={close} title={word(event, ar)}>
      <form
        className="review-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (event !== "request-changes") return submit();
          const rows = items.map((it) => {
            const f = targets[Number(it.key)];
            return {
              field_key: f?.key,
              instruction: it.instruction.trim(),
              target_record_id: f?.target ?? null,
            };
          });
          if (
            items.every((it) => it.key !== "") &&
            rows.every((c) => c.instruction && c.field_key)
          )
            submit(rows);
        }}
      >
        <p>
          {t(ar, "Submission", "النسخة")} {r.revision}
        </p>
        {event === "request-changes" && (
          <>
            {items.map((it, i) => (
              <fieldset key={i}>
                <Select
                  label={t(ar, "Field or document", "الحقل أو المستند")}
                  value={it.key}
                  onValueChange={(v) =>
                    setItems(
                      items.map((x, n) => (i === n ? { ...x, key: v } : x)),
                    )
                  }
                >
                  <option value="">{t(ar, "Choose…", "اختر…")}</option>
                  {targets.map((f, n) => (
                    <option
                      key={n}
                      value={String(n)}
                      disabled={items.some(
                        (x, j) => j !== i && x.key === String(n),
                      )}
                    >
                      {f.group} · {f.title}
                      {f.file ? " · " + f.value : ""}
                    </option>
                  ))}
                </Select>
                <label>
                  {t(ar, "Instruction for the worker", "التعليمات للعامل")}
                  <textarea
                    required
                    maxLength={2000}
                    value={it.instruction}
                    onChange={(e) =>
                      setItems(
                        items.map((x, n) =>
                          i === n ? { ...x, instruction: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((_, n) => n !== i))}
                  >
                    {t(ar, "Remove", "إزالة")}
                  </button>
                )}
              </fieldset>
            ))}
            <button
              type="button"
              disabled={items.length >= Math.min(100, targets.length)}
              onClick={() => setItems([...items, { key: "", instruction: "" }])}
            >
              {t(ar, "Add another correction", "إضافة تعديل آخر")}
            </button>
          </>
        )}
        <div className="review-tools">
          <button type="button" onClick={close} disabled={busy}>
            {t(ar, "Cancel", "إلغاء")}
          </button>
          <button
            disabled={
              busy ||
              (event === "request-changes" &&
                items.some((it) => !it.key || !it.instruction.trim()))
            }
          >
            {word(event, ar)}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

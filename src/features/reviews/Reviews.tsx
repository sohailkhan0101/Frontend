import { useSearchParams } from "react-router-dom";
import { searchRoles, roleText } from "../../api/taxonomy.api";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { documentsApi } from "../../api/documents.api";
import { skillsApi } from "../../api/skills.api";
import { authApi } from "../../api/auth.api";
import { Select } from "../../components/ui/Select";
import { Dialog } from "../../components/ui/primitives";
import { apiError } from "../../api/client";
import { ReviewSession } from "./ReviewSession";

import { usePreferences } from "../../stores/preferences";
import { taxonomyApi } from "../admin/taxonomy/api";
import { previewLocations } from "../../development/fixtures/locations";
import { referenceDataApi } from "../../api/reference-data.api";
import {
  reviewsApi,
  reviewChanges,
  reviewCorrections,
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
import { SubmissionChanges, SubmissionDetails } from "./SubmissionDetails";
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
  const [params, setParams] = useSearchParams();
  const [roleSearch, setRoleSearch] = useState("");
  const selectedId = params.get("case");
  const roleFilter = params.get("taxonomy_role_id") || "";
  const roleOptions = useQuery({
    queryKey: ["review-role-options", roleSearch],
    enabled: !preview && !selectedId,
    queryFn: ({ signal }) => searchRoles(roleSearch, signal),
  });

  const selectedRole = useQuery({
    queryKey: ["review-filter-role", roleFilter],
    enabled:
      !!roleFilter &&
      !preview &&
      !roleOptions.data?.some((role) => role.id === roleFilter),
    queryFn: () => taxonomyApi.detail(roleFilter),
  });
  function queueRow(id: string) {
    return (
      queue.data?.find((row) => row.id === id) ?? {
        id,
        review_scope: scope,
        full_name_en: null,
        full_name_ar: null,
      }
    );
  }
  const search = params.get("search") || "",
    status = statuses.find((s) => s === params.get("status"));
  const limit = Number(params.get("limit")) || 10,
    offset = Math.max(0, Number(params.get("offset")) || 0);
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    if (!("case" in values)) next.delete("offset");
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  }
  const queue = useQuery({
    queryKey: ["queue", scope, search, status, roleFilter, limit, offset],
    queryFn: () =>
      store.queue({
        scope,
        taxonomy_role_id: roleFilter || undefined,
        search: search.trim() || undefined,
        status,
        limit,
        offset,
      }),
    enabled: !selectedId,
  });
  const selected = selectedId ? queueRow(selectedId) : undefined;
  if (selected)
    return (
      <ReviewDetail
        store={store}
        row={selected}
        preview={preview}
        back={() => {
          change({ case: "", submission_id: "" });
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
            searchable
            hideLabel
            onSearchChange={setRoleSearch}
            label={word("taxonomy_role_id", ar)}
            value={roleFilter}
            onValueChange={(id) => change({ taxonomy_role_id: id })}
          >
            <option value="">
              {t(ar, "All occupational roles", "جميع الأدوار المهنية")}
            </option>
            {selectedRole.data &&
              !roleOptions.data?.some((role) => role.id === roleFilter) && (
                <option value={roleFilter}>
                  {String(
                    selectedRole.data.record[ar ? "name_ar" : "name_en"] ||
                      selectedRole.data.record.name_en,
                  )}
                </option>
              )}
            {preview ? (
              <option value="usher">
                {t(ar, "Event Usher", "مرشد فعاليات")}
              </option>
            ) : (
              roleOptions.data?.map((role) => (
                <option key={role.id} value={role.id}>
                  {roleText(role, locale).name}
                </option>
              ))
            )}
          </Select>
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
                    <button
                      className="review-link"
                      onClick={() => change({ case: r.id })}
                    >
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
  row: Pick<QueueItem, "id" | "review_scope" | "full_name_en" | "full_name_ar">;
  preview: boolean;
  back: () => void;
}) {
  const { locale } = usePreferences(),
    ar = locale === "ar";
  const [params, setParams] = useSearchParams();
  const revision = params.get("submission_id") ?? undefined;
  const setRevision = (id?: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set("submission_id", id);
    else next.delete("submission_id");
    setParams(next);
  };
  const [view, setView] = useState<"full" | "changes" | "history">("full"),
    [event, setEvent] = useState<Decision>(),
    [initialField, setInitialField] = useState("");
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
  const changes = reviewChanges(diff.data?.changes ?? null);
  const corrections = reviewCorrections(r?.corrections ?? []);
  const data = r?.submitted_details ?? {},
    role = obj(data.role ?? data.role_preference),
    roleId = String(role.taxonomy_role_id || role.id || "");
  const roleName = useQuery({
    queryKey: ["role", roleId],
    enabled: !!roleId && !preview,
    queryFn: () => taxonomyApi.detail(roleId),
  });
  const person = obj(data.personal ?? data.personal_details);
  const locations = preview ? previewLocations : referenceDataApi;
  const countryId = String(person.residence_country_id ?? "");
  const regions = useQuery({
    queryKey: ["review-regions", preview, countryId],
    enabled: !!countryId && !!person.region_id,
    queryFn: () => locations.regions(countryId),
  });
  const levels = useQuery({
    queryKey: ["review-education-levels"],
    enabled: !preview && !!(data.educations || data.education),
    queryFn: skillsApi.levels,
  });
  const languages = useQuery({
    queryKey: ["review-languages"],
    enabled: !preview && !!data.languages,
    queryFn: skillsApi.languageOptions,
  });
  const types = useQuery({
    queryKey: ["review-document-types"],
    enabled: !preview && !!data.documents,
    queryFn: documentsApi.types,
  });
  const countries = useQuery({
    queryKey: ["review-countries", preview],
    enabled: !!r && row.review_scope === "profile",
    queryFn: () => locations.countries(),
  });
  const cities = useQuery({
    queryKey: [
      "review-cities",
      preview,
      countryId,
      person.region_id,
      !!data.work_preferences,
    ],
    enabled:
      !!person.city_id || Array.isArray(obj(data.work_preferences).city_ids),
    queryFn: () =>
      locations.cities(
        data.work_preferences ? undefined : countryId || undefined,
        data.work_preferences
          ? undefined
          : (person.region_id as string | undefined),
      ),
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
    names[c.id] = (ar ? c.name_ar : c.name_en) || c.name_en;
    names["nationality_id:" + c.id] =
      (ar ? c.nationality_name_ar : c.nationality_name_en) || names[c.id];
  });
  for (const item of [
    ...(regions.data?.regions ?? []),
    ...(levels.data?.education_levels ?? []),
    ...(languages.data?.languages ?? []),
    ...(types.data?.document_types ?? []),
  ])
    names[item.id] = (ar ? item.name_ar : item.name_en) || item.name_en;
  const fields = snapshot(data, ar, names);
  const preceding =
    r?.history
      .map((h) => h.review_worker_submission_id)
      .filter((id): id is string => !!id) ?? [];
  const submissions = [...new Set(preceding)];
  const currentIndex = submissions.indexOf(r?.submission_id || "");
  const previousId =
    currentIndex > 0 ? submissions[currentIndex - 1] : undefined;
  const older = useQuery({
    queryKey: ["previous-review", row.id, previousId],
    enabled:
      view === "changes" &&
      changes.length > 0 &&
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
  const showBank =
    !preview &&
    !revision &&
    view === "full" &&
    r?.review_scope === "profile" &&
    !!access.data?.permissions.includes("bank.read");
  const bank = useQuery({
    queryKey: ["current-bank", r?.worker_profile_id],
    enabled: showBank,
    queryFn: () => reviewsApi.bank(r!.worker_profile_id),
  });

  function correctionLabel(c: Correction) {
    const match = fields.find(
      (f) => f.educationKey === c.field_key && f.target === c.target_record_id,
    );
    return match
      ? match.group + " · " + match.title
      : (fields.find((f) => f.key === c.field_key)?.title ??
          t(ar, "Requested correction", "التعديل المطلوب"));
  }
  const versionTitle = (n: number) => t(ar, "Submission ", "النسخة ") + n;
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
    !r ||
    (!preview && !access.data?.permissions.includes(r.review_scope + ".review"))
      ? []
      : r.status === "pending_review"
        ? ["start"]
        : r?.status === "under_review"
          ? [
              "request-changes",
              ...(r.requires_resubmission ||
              (!preview &&
                r.review_scope === "profile" &&
                !["bank.review", "document.review"].every((p) =>
                  access.data?.permissions.includes(p),
                ))
                ? []
                : ["approve" as const]),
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
            <div className="review-toolbar">
              <div className="review-tabs">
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
                <button
                  aria-pressed={view === "history"}
                  onClick={() => setView("history")}
                >
                  {t(ar, "Decision history", "سجل القرارات")}
                </button>
              </div>
              {!revision && !stale && !full.isError && (
                <div className="review-tools">
                  {actions.map((a) => (
                    <button
                      key={a}
                      onClick={() => {
                        setInitialField("");
                        setEvent(a);
                      }}
                    >
                      {word(a, ar)}
                    </button>
                  ))}
                </div>
              )}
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
              <SubmissionDetails
                requestEducationChange={
                  !revision &&
                  !stale &&
                  !full.isError &&
                  actions.includes("request-changes")
                    ? (field) => {
                        setInitialField(field.key);
                        setEvent("request-changes");
                      }
                    : undefined
                }
                fields={fields}
                store={store}
                reviewId={row.id}
                submission={r.submission_id}
                ar={ar}
                bank={
                  showBank && (
                    <div className="review-subsection">
                      <h3>
                        {t(
                          ar,
                          "Current bank accounts",
                          "الحسابات المصرفية الحالية",
                        )}
                      </h3>
                      {bank.isError ? (
                        <p role="alert">{problem(bank.error, ar)}</p>
                      ) : bank.isPending ? (
                        <p>{t(ar, "Loading…", "جارٍ التحميل…")}</p>
                      ) : !bank.data.length ? (
                        <p>
                          {t(
                            ar,
                            "No bank accounts on record.",
                            "لا توجد حسابات مصرفية مسجلة.",
                          )}
                        </p>
                      ) : (
                        bank.data.map((account, i) => (
                          <dl className="review-fields" key={i}>
                            {[
                              ["bank_name", account.bank_name],
                              [
                                "account_holder_name",
                                account.account_holder_name,
                              ],
                              ["iban", account.iban],
                              [
                                "current_account",
                                word(account.is_current ? "yes" : "no", ar),
                              ],
                              ["status", word(account.review_status, ar)],
                            ].map(([key, value]) => (
                              <div key={key}>
                                <dt>{word(key, ar)}</dt>
                                <dd>
                                  <bdi>{value}</bdi>
                                </dd>
                              </div>
                            ))}
                          </dl>
                        ))
                      )}
                    </div>
                  )
                }
              />
            ) : view === "history" ? (
              <div className="review-table-wrap">
                <table className="review-detail-table">
                  <caption className="sr-only">
                    {t(ar, "Decision history", "سجل القرارات")}
                  </caption>
                  <thead>
                    <tr>
                      {[
                        t(ar, "Decision", "القرار"),
                        t(ar, "Status", "الحالة"),
                        t(ar, "Date and time", "التاريخ والوقت"),
                        t(ar, "Submission", "النسخة"),
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.history.map((h, i) => (
                      <tr key={i}>
                        <th scope="row">{word(h.action_type, ar)}</th>
                        <td>{h.to_status ? word(h.to_status, ar) : "—"}</td>
                        <td>
                          {new Date(h.occurred_at).toLocaleString(locale)}
                        </td>
                        <td>
                          {h.review_worker_submission_id &&
                          h.review_worker_submission_id !== r.submission_id ? (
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
                          ) : h.review_worker_submission_id ? (
                            versionTitle(r.revision)
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : diff.isError ? (
              <p>{problem(diff.error, ar)}</p>
            ) : diff.isPending ? (
              <p>{t(ar, "Loading…", "جارٍ التحميل…")}</p>
            ) : !changes.length ? (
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
              <SubmissionChanges
                changes={changes}
                fields={fields}
                priorFields={priorFields}
                submission={r.submission_id}
                previous={previousId}
                store={store}
                reviewId={row.id}
                ar={ar}
              />
            )}
            {view !== "history" && corrections.length > 0 && (
              <section>
                <h2>{t(ar, "Correction instructions", "تعليمات التعديل")}</h2>
                <ul>
                  {corrections.map((c, i) => (
                    <li key={i}>
                      {correctionLabel(c)} · {c.instruction}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {event && (
              <DecisionDialog
                key={r.submission_id + event}
                {...{ r, event, fields, ar, busy, initialField }}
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
  initialField,
  fields,
  ar,
  busy,
  close,
  submit,
}: {
  r: Review;
  event: Decision;
  initialField: string;
  fields: Field[];
  ar: boolean;
  busy: boolean;
  close: () => void;
  submit: (rows?: Correction[]) => void;
}) {
  const [items, setItems] = useState([{ key: initialField, instruction: "" }]);
  const targets = fields.filter(
    (f) =>
      f.key.length <= 160 &&
      (!f.key.startsWith("educations.") || (f.educationKey && f.target)),
  );
  const general = r.requires_resubmission ? "profile" : "";
  const hasForms =
    Array.isArray(r.submitted_details?.forms) &&
    r.submitted_details.forms.length > 0;
  const choices = targets.filter((f) => !f.key.startsWith("forms."));
  return (
    <Dialog open onClose={close} title={word(event, ar)}>
      <form
        className="review-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (event !== "request-changes") return submit();
          const rows = items.map((it) => {
            const f = targets.find((f) => f.key === it.key);
            return {
              field_key:
                f?.educationKey ??
                f?.key ??
                (it.key === general || it.key === "forms" ? it.key : ""),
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
                  {general && (
                    <option value={general}>{word("profile", ar)}</option>
                  )}
                  {hasForms && (
                    <option value="forms">{word("forms", ar)}</option>
                  )}
                  {choices.map((f) => (
                    <option
                      key={f.key}
                      value={f.key}
                      disabled={items.some(
                        (x, j) => j !== i && x.key === f.key,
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
              disabled={
                items.length >=
                Math.min(
                  100,
                  choices.length + Number(hasForms) + Number(!!general),
                )
              }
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

import { ApiError, request } from "../../api/client";
import { useLabels } from "./labels";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { z } from "zod";
import type { AdminIdentity } from "../admin/access";
import * as C from "./contracts";
import {
  Editor,
  Pager,
  Pick,
  Results,
  Table,
  useRead,
  useView,
  useWork,
  write,
  pageOf,
  generatedCode,
  type Field,
} from "./shared";
import { useHiringRead, useHiringText } from "../applications/shared";
import { richText, BilingualDraft } from "./PolicyText";
export function PolicyReading({
  version,
  history = false,
  language,
}: {
  version: string;
  history?: boolean;
  language?: string;
}) {
  const { locale, local } = useHiringText(),
    q = useRead(
      (history ? "/admin/policy-history" : "/policies") +
        "/versions/" +
        encodeURIComponent(version),
      C.PublishedContent,
      { locale: language || locale },
      true,
      history ? "access" : "public",
    );
  return (
    <Results q={q}>
      {(r) => (
        <article>
          <h2>
            {language
              ? language === "ar"
                ? r.title_ar
                : r.title_en
              : local(r.title_en, r.title_ar)}{" "}
            · {r.version_label}
          </h2>
          {richText(r.content)}
        </article>
      )}
    </Results>
  );
}
export function PublicCatalogue() {
  const { say, local } = useHiringText(),
    { p, change } = useView(),
    q = useRead("/policies", C.PublishedPolicy.array(), {}, true, "public");
  return (
    <>
      <h1>{say("Policies", "السياسات")}</h1>
      {p.get("detail") ? (
        <>
          <button onClick={() => change({ detail: "" })}>
            ← {say("Policies", "السياسات")}
          </button>
          <PolicyReading version={p.get("detail")!} />
        </>
      ) : (
        <Results q={q}>
          {(rows) =>
            rows.map((d) => (
              <button
                key={d.version_id}
                onClick={() => change({ detail: d.version_id })}
              >
                {local(d.title_en, d.title_ar)} · {d.version_label}
              </button>
            ))
          }
        </Results>
      )}
    </>
  );
}
export function WorkerPolicies() {
  const { human } = useLabels();
  const { say, local, locale } = useHiringText(),
    q = useRead("/workers/me/policies", C.PolicyState),
    work = useWork(),
    [opened, set] = useState(""),
    { p } = useView();
  return (
    <>
      <h1>{say("My policies and choices", "سياساتي وخياراتي")}</h1>
      {p.get("return") === "registration" && (
        <Link to="/onboarding/review">
          ← {say("Return to registration", "العودة إلى التسجيل")}
        </Link>
      )}
      <Link to="/policy-history">
        {say("My decision history", "سجل قراراتي")}
      </Link>
      <Results q={q}>
        {(state) => (
          <>
            {!state.outstanding_documents.length && (
              <p>
                {say(
                  "Your policy documents are up to date.",
                  "مستندات السياسات محدثة.",
                )}
              </p>
            )}
            {state.outstanding_documents.map((d) => (
              <article key={d.version_id}>
                <button onClick={() => set(d.version_id)}>
                  {local(d.title_en, d.title_ar)} · {d.version_label}
                </button>
                {opened === d.version_id && (
                  <DecisionDocument doc={d} done={() => set("")} />
                )}
              </article>
            ))}
            {state.consent_purposes.map((p) => (
              <article key={p.id} className="opportunity-card forms-stack">
                <h3>{local(p.name_en, p.name_ar)}</h3>
                <p>{local(p.description_en, p.description_ar)}</p>
                <p>
                  {p.is_required_for_onboarding
                    ? say("Required for registration", "مطلوب للتسجيل")
                    : say("Optional", "اختياري")}{" "}
                  ·{" "}
                  {p.decision ? human(p.decision) : say("Undecided", "لم يحدد")}{" "}
                  {p.needs_renewal &&
                    say("· Renewal required", "· يلزم التجديد")}
                </p>
                <div className="forms-inline">
                  {[
                    ...(p.is_active &&
                    (p.decision !== "granted" || p.needs_renewal)
                      ? [
                          "granted",
                          ...(p.decision !== "declined" || p.needs_renewal
                            ? ["declined"]
                            : []),
                        ]
                      : []),
                    ...(p.can_be_withdrawn && p.decision === "granted"
                      ? ["withdrawn"]
                      : []),
                  ].map((decision) => (
                    <button
                      key={decision}
                      disabled={work.busy}
                      onClick={() =>
                        void work.perform(() =>
                          write(
                            "/workers/me/consent-purposes/" +
                              p.id +
                              "/decisions",
                            "POST",
                            {
                              decision,
                              locale,
                              row_version: p.row_version,
                              previous_event_id: p.current_event_id,
                            },
                            C.HistoryEntry,
                          ),
                        )
                      }
                    >
                      {decision === "granted"
                        ? say("Grant", "موافقة")
                        : decision === "declined"
                          ? say("Decline", "رفض")
                          : say("Withdraw consent", "سحب الموافقة")}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </>
        )}
      </Results>
      {work.error && <p role="alert">{work.error}</p>}
    </>
  );
}
function DecisionDocument({
  doc: d,
  done,
}: {
  doc: z.infer<typeof C.PublishedPolicy>;
  done: () => void;
}) {
  const { locale, say } = useHiringText(),
    q = useRead(
      "/policies/versions/" + d.version_id,
      C.PublishedContent,
      { locale },
      true,
      "public",
    ),
    work = useWork();
  return (
    <Results q={q}>
      {(r) => (
        <>
          {richText(r.content)}
          {r.required_action && (
            <button
              disabled={work.busy}
              onClick={() =>
                void work.perform(async () => {
                  await write(
                    "/workers/me/policies/" + d.version_id + "/acceptance",
                    "POST",
                    { locale, action: r.required_action },
                    C.HistoryEntry,
                  );
                  window.dispatchEvent(new Event("worker-policies-updated"));
                  done();
                })
              }
            >
              {r.required_action === "accepted"
                ? say("Accept", "قبول")
                : say("Acknowledge", "إقرار بالاطلاع")}
            </button>
          )}
          {work.error && <p role="alert">{work.error}</p>}
        </>
      )}
    </Results>
  );
}
export function Evidence({ admin = false }: { admin?: boolean }) {
  const { human } = useLabels();
  const { say, local } = useHiringText(),
    { p, page, size, change } = useView(),
    user = p.get("user") || "",
    [search, set] = useState(""),
    users = useRead(
      "/admin/policy-history/users",
      pageOf(C.UserOption),
      { q: search, page: 1, page_size: 30 },
      admin,
    ),
    q = useRead(
      (admin ? "/admin" : "/workers/me") + "/policy-history",
      pageOf(C.HistoryEntry),
      {
        page,
        page_size: size,
        user_id: admin ? user : undefined,
        purpose_id: admin ? p.get("purpose") || undefined : undefined,
        version_id: p.get("edition") || undefined,
      },
      !admin || !!user,
    );
  return (
    <>
      <h2>{say("Decision history", "سجل القرارات")}</h2>
      {admin && (
        <>
          <input
            placeholder={say("Find worker", "ابحث عن عامل")}
            value={search}
            onChange={(e) => set(e.target.value)}
          />
          <Results q={users}>
            {(u) => (
              <Pick
                label={say("Worker", "العامل")}
                value={user}
                change={(v) =>
                  change({ user: v, edition: "", detail: "", purpose: "" })
                }
                options={u.items.map((w) => ({
                  value: w.user_id,
                  label:
                    local(w.full_name_en, w.full_name_ar) + " · " + w.email,
                }))}
              />
            )}
          </Results>
        </>
      )}
      {p.get("purpose") && (
        <button onClick={() => change({ purpose: "" })}>
          {say("All purposes", "كل الأغراض")}
        </button>
      )}
      {(!admin || user) && (
        <Results q={q}>
          {(l) => (
            <>
              {l.items.map((r) => (
                <article key={r.id}>
                  <h3>
                    {String(r.evidence.title || "")}{" "}
                    {String(r.evidence.version_label || "")}
                  </h3>
                  <p>
                    {human(r.action)} · {r.locale} · {r.occurred_at}
                  </p>
                  <p>{String(r.evidence.description || "")}</p>
                  {!!r.evidence.content_sha256 &&
                    ((
                      <small>
                        SHA-256 · {String(r.evidence.content_sha256)}
                      </small>
                    ) as ReactNode)}
                  {admin && r.purpose_id && (
                    <button
                      onClick={() =>
                        change({
                          purpose: r.purpose_id!,
                          detail: "",
                          edition: "",
                        })
                      }
                    >
                      {say("Decisions for this purpose", "قرارات هذا الغرض")}
                    </button>
                  )}
                  {admin && r.version_id && (
                    <button
                      onClick={() =>
                        change({
                          detail: r.version_id!,
                          edition: r.version_id!,
                          receipt_locale: r.locale,
                        })
                      }
                    >
                      {say("Read this edition", "عرض الإصدار")}
                    </button>
                  )}
                </article>
              ))}
              {!l.items.length && (
                <p>{say("No decisions recorded", "لا توجد قرارات مسجلة")}</p>
              )}
              <Pager
                pages={l.pagination.total_pages}
                total={l.pagination.total_items}
              />
            </>
          )}
        </Results>
      )}
      {admin && p.get("detail") && (
        <>
          <button onClick={() => change({ detail: "", edition: "" })}>
            {say("All editions", "كل الإصدارات")}
          </button>
          <PolicyReading
            version={p.get("detail")!}
            history
            language={p.get("receipt_locale") || undefined}
          />
        </>
      )}
    </>
  );
}
export function AdminPolicies({ viewer }: { viewer: AdminIdentity }) {
  const { human } = useLabels();
  const { p, change, page, size } = useView(),
    { say, local } = useHiringText(),
    manage = viewer.permissions.includes("policy.manage"),
    publish = viewer.permissions.includes("policy.publish"),
    audit = viewer.permissions.includes("consent.read"),
    tab = p.get("tab") || (manage ? "versions" : audit ? "history" : "release"),
    id = p.get("detail") || "",
    look = useRead(
      "/admin/policies/lookups",
      C.PolicyLookups,
      {},
      manage && tab === "versions",
    ),
    list = useRead(
      "/admin/policies",
      pageOf(C.PolicyVersion),
      {
        page,
        page_size: size,
        status: p.get("status") || undefined,
        document_id: p.get("document") || undefined,
      },
      manage && tab === "versions" && !id,
    ),
    work = useWork();
  return (
    <section className="staff-directory-body forms-stack forms-workspace governance-view">
      <div className="forms-inline">
        {(
          [
            [manage, "versions", say("Policy editions", "إصدارات السياسات")],
            [manage, "purposes", say("Consent purposes", "أغراض الموافقة")],
            [audit, "history", say("Decision evidence", "أدلة القرارات")],
          ] as const
        ).map(
          ([ok, k, t]) =>
            ok && (
              <button
                key={k}
                onClick={() =>
                  change({
                    tab: k,
                    detail: "",
                    edition: "",
                    document: "",
                    user: "",
                  })
                }
              >
                {t}
              </button>
            ),
        )}
      </div>
      {tab === "history" && audit ? (
        <Evidence admin />
      ) : tab === "purposes" && manage ? (
        <Purposes />
      ) : tab === "release" && publish ? (
        <Release
          id={id}
          version={Number(p.get("version"))}
          status={p.get("state") || ""}
        />
      ) : tab === "versions" && manage ? (
        <>
          {id && (
            <button onClick={() => change({ detail: "" })}>
              ← {say("Policy editions", "إصدارات السياسات")}
            </button>
          )}
          {id === "new" ? (
            <Results q={look}>
              {(l) => (
                <Editor
                  fields={[
                    {
                      key: "document_type",
                      label: say("Document type", "نوع المستند"),
                      options: l.document_types.map((t) => ({
                        value: t.code,
                        label: local(t.name_en, t.name_ar),
                      })),
                    },
                    ...titleFields(say),
                    {
                      key: "version_label",
                      label: say("Edition label", "اسم الإصدار"),
                    },
                    {
                      key: "requires_acceptance",
                      label: say("Requires acceptance", "يتطلب القبول"),
                      kind: "check",
                    },
                  ]}
                  label={say("Create draft", "إنشاء مسودة")}
                  disabled={work.busy}
                  submit={(v) =>
                    void work.perform(async () => {
                      const d = await write(
                        "/admin/policies",
                        "POST",
                        {
                          ...v,
                          code: generatedCode("policy"),
                          requires_acceptance: v.requires_acceptance === "true",
                        },
                        C.PolicyContent,
                      );
                      change({ detail: d.version_id });
                    })
                  }
                />
              )}
            </Results>
          ) : id ? (
            <Edition key={id} id={id} publish={publish} />
          ) : (
            <>
              <div className="forms-inline">
                <button onClick={() => change({ detail: "new" })}>
                  {say("Create document", "إنشاء مستند")}
                </button>
                <Pick
                  label={say("Edition status", "حالة الإصدار")}
                  value={p.get("status") || ""}
                  change={(v) => change({ status: v })}
                  options={(look.data?.version_statuses || []).map((s) => ({
                    value: s.code,
                    label: local(s.name_en, s.name_ar),
                  }))}
                />
                {p.get("document") && (
                  <button onClick={() => change({ document: "" })}>
                    {say("All documents", "كل المستندات")}
                  </button>
                )}
              </div>
              <Results q={list}>
                {(l) => (
                  <>
                    <Table
                      head={[
                        say("Document", "المستند"),
                        say("Edition", "الإصدار"),
                        say("Status", "الحالة"),
                        say("Effective from", "يسري من"),
                      ]}
                      rows={l.items.map((r) => [
                        <button
                          onClick={() => change({ detail: r.version_id })}
                        >
                          {local(r.title_en, r.title_ar)}
                        </button>,
                        <button
                          onClick={() => change({ document: r.document_id })}
                        >
                          {r.version_label}
                        </button>,
                        human(r.version_status),
                        r.effective_from || "—",
                      ])}
                    />
                    <Pager
                      total={l.pagination.total_items}
                      pages={l.pagination.total_pages}
                    />
                  </>
                )}
              </Results>
            </>
          )}
        </>
      ) : null}
      {work.error && <p role="alert">{work.error}</p>}
    </section>
  );
}
type Say = (e: string, a: string) => string;
const titleFields = (say: Say): Field[] => [
  { key: "title_en", label: say("English title", "العنوان الإنجليزي") },
  { key: "title_ar", label: say("Arabic title", "العنوان العربي") },
];
function Edition({ id, publish }: { id: string; publish: boolean }) {
  const url = "/admin/policies/versions/" + id,
    q = useRead(url, C.PolicyContent),
    { say, local } = useHiringText(),
    work = useWork(),
    { change } = useView();
  const documentId = q.data?.document_id;
  const publishedTitle = useHiringRead(
    ["published-policy-title", documentId],
    async () => {
      for (let page = 1; ; page++) {
        const editions = await request(
          { url: "/admin/policies", params: { document_id: documentId, page, page_size: 50 } },
          pageOf(C.PolicyVersion),
          "access",
        );
        if (editions.items.some((edition) => edition.published_at)) return true;
        if (page >= editions.pagination.total_pages) return false;
      }
    },
    q.data?.version_status === "draft",
  );
  return (
    <Results q={q}>
      {(r) => (
        <>
          <h2>
            {local(r.title_en, r.title_ar)} · {r.version_label}
          </h2>
          {["en", "ar"].map((lang) => (
            <article key={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
              {richText(r.content[lang])}
            </article>
          ))}
          {r.version_status === "draft" ? (
            <BilingualDraft
              key={r.row_version}
              record={r}
              lockTitles={publishedTitle.data !== false}
              busy={work.busy}
              save={(body) =>
                void work.perform(() =>
                  write(url, "PATCH", body, C.PolicyContent),
                )
              }
            />
          ) : (
            <Editor
              fields={[
                {
                  key: "version_label",
                  label: say("New edition label", "اسم الإصدار الجديد"),
                },
              ]}
              label={say("Create revision", "إنشاء إصدار")}
              disabled={work.busy}
              submit={(v) =>
                void work.perform(async () => {
                  const d = await write(
                    url + "/revise",
                    "POST",
                    { ...v, row_version: r.row_version },
                    C.PolicyContent,
                  );
                  change({ detail: d.version_id });
                })
              }
            />
          )}
          {publish ? (
            <Release
              key={r.row_version}
              id={id}
              status={r.version_status}
              version={r.row_version}
            />
          ) : (
            <button
              onClick={() => {
                const u = new URL(window.location.href);
                u.search = new URLSearchParams({
                  tab: "release",
                  detail: id,
                  version: String(r.row_version),
                  state: r.version_status,
                  edition:
                    local(r.title_en, r.title_ar) + " · " + r.version_label,
                }).toString();
                void navigator.clipboard.writeText(u.href);
              }}
            >
              {say("Copy publisher handoff link", "نسخ رابط الناشر")}
            </button>
          )}
          {work.error && <p role="alert">{work.error}</p>}
        </>
      )}
    </Results>
  );
}
function Release({
  id,
  status,
  version,
}: {
  id: string;
  status: string;
  version: number;
}) {
  const { p } = useView();
  const { say } = useHiringText(),
    work = useWork(),
    [saved, set] = useState(false);
  if (!id || !version)
    return (
      <p>
        {say(
          "Open the edition link supplied by a policy manager.",
          "افتح رابط الإصدار المقدم من مدير السياسات.",
        )}
      </p>
    );
  if (saved) return <p>{say("Edition updated", "تم تحديث الإصدار")}</p>;
  if (status === "retired") return null;
  return (
    <>
      {p.get("tab") === "release" && (
        <h2>
          {p.get("edition") || say("Reviewed edition", "الإصدار المراجع")}
        </h2>
      )}
      {work.error && <p role="alert">{work.error}</p>}
      <Editor
        fields={
          status === "draft"
            ? [
                {
                  key: "effective_from",
                  kind: "datetime-local",
                  label: say(
                    "Schedule publication (optional)",
                    "جدولة النشر (اختياري)",
                  ),
                  optional: true,
                },
              ]
            : []
        }
        label={
          status === "draft"
            ? say("Confirm publication", "تأكيد النشر")
            : say("Confirm retirement", "تأكيد الإيقاف")
        }
        disabled={work.busy}
        submit={(v) =>
          void work.perform(async () => {
            if (v.effective_from && Date.parse(v.effective_from) <= Date.now())
              throw new ApiError(
                "validation_error",
                422,
                0,
                {},
                undefined,
                say(
                  "Choose a future publication time.",
                  "اختر وقت نشر مستقبلياً.",
                ),
              );
            await write(
              "/admin/policies/versions/" +
                encodeURIComponent(id) +
                (status === "draft" ? "/publish" : "/retire"),
              "POST",
              {
                row_version: version,
                effective_from: v.effective_from
                  ? new Date(v.effective_from).toISOString()
                  : undefined,
              },
              C.PolicyContent,
            );
            set(true);
          })
        }
      />
    </>
  );
}
function Purposes() {
  const url = "/admin/consent-purposes",
    q = useRead(url, C.Purpose.array()),
    { say, local } = useHiringText(),
    [edit, set] = useState<z.infer<typeof C.Purpose> | null>(),
    work = useWork();
  return (
    <>
      <button onClick={() => set(null)}>
        {say("Add purpose", "إضافة غرض")}
      </button>
      <Results q={q}>
        {(rows) => (
          <Table
            head={[say("Purpose", "الغرض"), say("Status", "الحالة")]}
            rows={rows.map((p) => [
              <button onClick={() => set(p)}>
                {local(p.name_en, p.name_ar)}
              </button>,
              p.is_active ? say("Active", "نشط") : say("Retired", "متوقف"),
            ])}
          />
        )}
      </Results>
      {edit !== undefined && (
        <Editor
          key={edit?.id || "new"}
          initial={
            edit
              ? Object.fromEntries(
                  Object.entries(edit).map(([k, v]) => [k, String(v ?? "")]),
                )
              : {}
          }
          fields={[
            { key: "name_en", label: say("English name", "الاسم الإنجليزي") },
            { key: "name_ar", label: say("Arabic name", "الاسم العربي") },
            {
              key: "description_en",
              label: say("English wording", "النص الإنجليزي"),
              kind: "area",
            },
            {
              key: "description_ar",
              label: say("Arabic wording", "النص العربي"),
              kind: "area",
            },
            {
              key: "is_required_for_onboarding",
              label: say("Required for onboarding", "مطلوب للتسجيل"),
              kind: "check",
            },
            {
              key: "can_be_withdrawn",
              label: say("Withdrawal allowed", "يمكن السحب"),
              kind: "check",
            },
            ...(edit
              ? [
                  {
                    key: "is_active",
                    label: say("Active", "نشط"),
                    kind: "check" as const,
                  },
                ]
              : []),
          ]}
          label={say("Save purpose", "حفظ الغرض")}
          disabled={work.busy}
          submit={(v) =>
            void work.perform(async () => {
              await write(
                url + (edit ? "/" + edit.id : ""),
                edit ? "PATCH" : "POST",
                {
                  name_en: v.name_en,
                  name_ar: v.name_ar,
                  description_en: v.description_en,
                  description_ar: v.description_ar,
                  is_required_for_onboarding:
                    v.is_required_for_onboarding === "true",
                  can_be_withdrawn: v.can_be_withdrawn === "true",
                  ...(edit
                    ? {
                        row_version: edit.row_version,
                        is_active: v.is_active === "true",
                      }
                    : { code: generatedCode("purpose") }),
                },
                C.Purpose,
              );
              set(undefined);
            })
          }
        />
      )}{" "}
      {work.error && <p role="alert">{work.error}</p>}
    </>
  );
}

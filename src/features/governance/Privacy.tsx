import { ApiError } from "../../api/client";
import { useLabels } from "./labels";
import { useState } from "react";
import { z } from "zod";
import * as C from "./contracts";
import {
  Editor,
  Pick,
  Results,
  Pager,
  Table,
  pageOf,
  useRead,
  useView,
  useWork,
  write,
  type Field,
} from "./shared";
import { useHiringText } from "../applications/shared";
const closed = ["completed", "partially_completed", "rejected", "cancelled"];
const iso = (s: string) =>
  s && Number.isFinite(Date.parse(s)) ? new Date(s).toISOString() : undefined;
export function PrivacyCases({ admin = false }: { admin?: boolean }) {
  const { human, opts } = useLabels();
  const { p, page, size, change } = useView(),
    id = p.get("detail") || "",
    { say, local } = useHiringText(),
    url = (admin ? "/admin" : "/workers/me") + "/privacy-requests",
    work = useWork(),
    [search, searchStaff] = useState("");
  const look = useRead(url + "/lookups", C.CaseLookups, {}, admin),
    types = useRead(
      url + "/types",
      C.PrivacyOption.array(),
      {},
      !admin && id === "new",
    );
  const people = useRead(
    url + "/assignees",
    pageOf(C.Person),
    { search: search || undefined, page: 1, page_size: 30 },
    admin,
  );
  const filters = Object.fromEntries(
    [
      "reference",
      "status",
      "request_type_id",
      "assignee_id",
      "overdue",
      "due_from",
      "due_to",
    ]
      .filter((k) => p.get(k))
      .map((k) => [k, k.startsWith("due_") ? iso(p.get(k)!) : p.get(k)]),
  );
  const list = useRead(
    url,
    pageOf(
      C.Case.extend({
        requester: C.Person.optional(),
        assignee: C.Person.nullish(),
      }),
    ),
    { ...(admin ? filters : {}), page, page_size: size },
    !id,
  );
  const back = () => change({ detail: "" });
  return (
    <section className="staff-directory-body forms-stack forms-workspace governance-view">
      {!admin && <h1>{say("My privacy requests", "طلبات الخصوصية")}</h1>}
      {id ? (
        <>
          <button onClick={back}>
            ← {say("Back to requests", "العودة للطلبات")}
          </button>
          {id === "new" && !admin ? (
            <Results q={types}>
              {(t) => (
                <Editor
                  fields={[
                    {
                      key: "request_type_id",
                      label: say("Request type", "نوع الطلب"),
                      options: t.map((x) => ({
                        value: x.id,
                        label: local(x.name_en, x.name_ar),
                      })),
                    },
                    {
                      key: "details",
                      label: say("Request details", "تفاصيل الطلب"),
                      kind: "area",
                      maxLength: 4000,
                    },
                  ]}
                  label={say("Submit request", "إرسال الطلب")}
                  disabled={work.busy}
                  submit={(v) =>
                    void work.perform(async () => {
                      const r = await write(
                        url,
                        "POST",
                        { ...v, details: v.details.trim() },
                        C.WorkerDetail,
                      );
                      change({ detail: r.id });
                    })
                  }
                />
              )}
            </Results>
          ) : (
            <CaseDetail
              key={id}
              url={url + "/" + encodeURIComponent(id)}
              admin={admin}
              look={look.data}
              people={people.data?.items || []}
              search={searchStaff}
            />
          )}
        </>
      ) : (
        <>
          {admin ? (
            <div className="forms-inline">
              <label>
                {say("Reference", "المرجع")}
                <input
                  value={p.get("reference") || ""}
                  onChange={(e) => change({ reference: e.target.value })}
                />
              </label>
              <Pick
                label={say("Type", "النوع")}
                value={p.get("request_type_id") || ""}
                change={(v) => change({ request_type_id: v })}
                options={(look.data?.request_types || []).map((x) => ({
                  value: x.id,
                  label: local(x.name_en, x.name_ar),
                }))}
              />
              <Pick
                label={say("Status", "الحالة")}
                value={p.get("status") || ""}
                change={(v) => change({ status: v })}
                options={opts(look.data?.statuses || [])}
              />
              <input
                aria-label={say("Find assignee", "بحث عن مسؤول")}
                placeholder={say("Find assignee", "بحث عن مسؤول")}
                onChange={(e) => searchStaff(e.target.value)}
              />
              <Pick
                label={say("Assigned to", "المسؤول")}
                value={p.get("assignee_id") || ""}
                change={(v) => change({ assignee_id: v })}
                options={(people.data?.items || []).map((x) => ({
                  value: x.id,
                  label: x.email,
                }))}
              />
              <Pick
                label={say("Deadline status", "حالة المهلة")}
                value={p.get("overdue") || ""}
                change={(v) => change({ overdue: v })}
                options={[
                  { value: "true", label: say("Overdue", "متأخر") },
                  {
                    value: "false",
                    label: say("Within deadline", "ضمن المهلة"),
                  },
                ]}
              />
              {["due_from", "due_to"].map((k) => (
                <label key={k}>
                  {k === "due_from"
                    ? say("Due from", "المهلة من")
                    : say("Due through", "المهلة حتى")}
                  <input
                    type="datetime-local"
                    value={p.get(k) || ""}
                    onChange={(e) => change({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          ) : (
            <button onClick={() => change({ detail: "new" })}>
              {say("New privacy request", "طلب خصوصية جديد")}
            </button>
          )}
          <Results q={list}>
            {(l) => (
              <>
                <Table
                  head={[
                    say("Reference", "المرجع"),
                    ...(admin
                      ? [
                          say("Requester", "مقدم الطلب"),
                          say("Assignee", "المسؤول"),
                        ]
                      : []),
                    say("Request type", "نوع الطلب"),
                    say("Status", "الحالة"),
                    say("Received", "تاريخ الاستلام"),
                    say("Deadline", "المهلة"),
                  ]}
                  rows={l.items.map((r) => [
                    <button onClick={() => change({ detail: r.id })}>
                      {r.request_number}
                    </button>,
                    ...(admin
                      ? [r.requester?.email, r.assignee?.email || "—"]
                      : []),
                    local(r.request_type.name_en, r.request_type.name_ar),
                    human(r.request_status),
                    r.received_at,
                    r.extended_due_at || r.due_at || "—",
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
      {work.error && <p role="alert">{work.error}</p>}
    </section>
  );
}
function CaseDetail({
  url,
  admin,
  look,
  people,
  search,
}: {
  url: string;
  admin: boolean;
  look?: z.infer<typeof C.CaseLookups>;
  people: z.infer<typeof C.Person>[];
  search: (s: string) => void;
}) {
  const { human, opts } = useLabels();
  const { say, local } = useHiringText(),
    q = useRead(
      url.replace("/admin/", "/workers/me/"),
      C.WorkerDetail,
      {},
      !admin,
    ),
    staff = useRead(
      url.replace("/workers/me/", "/admin/"),
      C.AdminDetail,
      {},
      admin,
    ),
    work = useWork(),
    [action, set] = useState("");
  const r = admin ? staff.data : q.data,
    s = admin ? staff.data : undefined;
  if (!r || (admin ? staff : q).isError)
    return <Results q={admin ? staff : q}>{() => null}</Results>;
  const locked = closed.includes(r.request_status),
    identity = r.request_status === "identity_verification",
    waiting = identity && !s?.identity_verified_at;
  const actions: Record<string, string> = admin
    ? {
        assignee: say("Assign", "تعيين"),
        ...(!waiting ? { status: say("Change status", "تغيير الحالة") } : {}),
        ...(waiting
          ? { "identity-confirmation": say("Confirm identity", "تأكيد الهوية") }
          : {}),
        deadline: say("Set or extend deadline", "تعديل المهلة"),
        actions: say("Add internal note", "إضافة ملاحظة داخلية"),
        resolution: say("Resolve case", "إغلاق الطلب"),
      }
    : { cancel: say("Cancel request", "إلغاء الطلب") };
  const fields: Record<string, Field[]> = {
    assignee: [
      {
        key: "assignee_id",
        label: say("Staff member", "الموظف"),
        options: people.map((p) => ({ value: p.id, label: p.email })),
      },
    ],
    status: [
      {
        key: "status",
        label: say("New status", "الحالة الجديدة"),
        options: opts(
          ["identity_verification", "in_review", "in_progress"].filter(
            (v) => v !== r.request_status,
          ),
        ),
      },
    ],
    deadline: [
      {
        key: "due_at",
        label: say("New deadline", "المهلة الجديدة"),
        kind: "datetime-local",
      },
      { key: "reason", label: say("Reason", "السبب"), kind: "area" },
    ],
    actions: [
      {
        key: "note",
        label: say("Internal note", "ملاحظة داخلية"),
        kind: "area",
      },
      {
        key: "action_status",
        label: say("Action status", "حالة الإجراء"),
        options: opts(look?.action_statuses || []),
        optional: true,
      },
    ],
    resolution: [
      {
        key: "status",
        label: say("Outcome", "النتيجة"),
        options: opts(
          (look?.outcomes || []).filter((x) => !waiting || x === "rejected"),
        ),
      },
      {
        key: "explanation",
        label: say("Explanation for worker", "التوضيح للعامل"),
        kind: "area",
      },
    ],
  };
  return (
    <>
      <h2>{local(r.request_type.name_en, r.request_type.name_ar)}</h2>
      <p>
        {r.request_number} · {human(r.request_status)}
      </p>
      <p>{r.details}</p>
      <dl>
        {[
          [say("Received", "تاريخ الاستلام"), r.received_at],
          [say("Original deadline", "المهلة الأصلية"), r.due_at],
          [say("Extended deadline", "المهلة الممددة"), r.extended_due_at],
          [say("Resolution", "النتيجة"), r.resolution],
          [say("Completed", "تاريخ الإغلاق"), r.completed_at],
          [say("Requester", "مقدم الطلب"), s?.requester.email],
          [say("Assigned to", "المسؤول"), s?.assignee?.email],
          [say("Identity verified", "تأكيد الهوية"), s?.identity_verified_at],
          [say("Extension reason", "سبب التمديد"), s?.extension_reason],
        ].map(
          ([k, v]) =>
            v && (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ),
        )}
      </dl>
      {s && (
        <>
          <h3>{say("Internal actions", "الإجراءات الداخلية")}</h3>
          {s.actions.map((a, i) => (
            <p key={i}>
              {human(a.action_type)} · {human(a.action_status)} ·{" "}
              {a.performed_at} · {a.performed_by?.email} {a.note}{" "}
              {a.assignee?.email} {a.due_at}
            </p>
          ))}
          <h3>{say("Status history", "سجل الحالة")}</h3>
          {s.status_history.map((h, i) => (
            <p key={i}>
              {human(h.from_status || "")} → {human(h.to_status)} ·{" "}
              {h.changed_at} {h.changed_by?.email}
            </p>
          ))}
        </>
      )}
      {!locked && (
        <>
          <Pick
            label={say("Action", "الإجراء")}
            value={action}
            change={set}
            options={Object.entries(actions).map(([value, label]) => ({
              value,
              label,
            }))}
          />
          {action === "assignee" && (
            <input
              placeholder={say("Search staff email", "بحث بالبريد")}
              onChange={(e) => search(e.target.value)}
            />
          )}
          {actions[action] && (
            <Editor
              key={action + r.row_version}
              fields={fields[action] || []}
              label={say("Confirm", "تأكيد") + " · " + actions[action]}
              disabled={work.busy}
              submit={(v) =>
                void work.perform(async () => {
                  await write(
                    url + "/" + action,
                    ["assignee", "deadline", "status"].includes(action)
                      ? "PATCH"
                      : "POST",
                    {
                      ...v,
                      ...(v.due_at ? { due_at: iso(v.due_at) } : {}),
                      row_version: r.row_version,
                    },
                    C.WorkerDetail,
                  );
                  set("");
                })
              }
            />
          )}
        </>
      )}
      {work.error && <p role="alert">{work.error}</p>}
    </>
  );
}
export function Retention({ holds }: { holds: boolean }) {
  const { human, opts } = useLabels();
  const url = "/admin/retention",
    path = url + (holds ? "/holds" : "/rules"),
    { p, page, size, change } = useView(),
    { say, local } = useHiringText(),
    look = useRead(url + "/lookups", C.RetentionOptions),
    [editing, edit] = useState<z.infer<typeof C.Rule> | null>(),
    [release, setRelease] = useState<z.infer<typeof C.Hold>>(),
    [target, setTarget] = useState(""),
    [search, setSearch] = useState(""),
    work = useWork(),
    type = p.get("target_table") || "";
  const targets = useRead(
      url + "/targets",
      pageOf(C.TargetOption),
      { target_table: type, search, page: 1, page_size: 30 },
      holds && !!type,
    ),
    rules = useRead(
      url + "/rules",
      pageOf(C.Rule),
      { page, page_size: size },
      !holds,
    ),
    list = useRead(
      url + "/holds",
      pageOf(C.Hold),
      {
        page,
        page_size: size,
        target_table: type || undefined,
        target_record_id: target || undefined,
        status: p.get("status") || undefined,
      },
      holds,
    );
  function clear() {
    edit(undefined);
    setRelease(undefined);
  }
  const labels = (arr: z.infer<typeof C.PrivacyOption>[] | undefined) =>
    (arr || []).map((x) => ({
      value: x.id,
      label: local(x.name_en, x.name_ar),
    }));
  const f: Field[] = holds
    ? release
      ? [
          {
            key: "reason",
            label: say("Release reason", "سبب الرفع"),
            kind: "area",
          },
        ]
      : [
          {
            key: "reason",
            label: say("Hold reason", "سبب الحفظ"),
            kind: "area",
          },
          {
            key: "expires_at",
            label: say("Expires at", "ينتهي في"),
            kind: "datetime-local",
            optional: true,
          },
        ]
    : [
        ...(!editing
          ? [
              {
                key: "personal_data_category_id",
                label: say("Data category", "فئة البيانات"),
                options: labels(look.data?.personal_data_categories),
                optional: true,
              },
              {
                key: "processing_activity_id",
                label: say("Processing activity", "نشاط المعالجة"),
                options: labels(look.data?.processing_activities),
                optional: true,
              },
            ]
          : []),
        {
          key: "retention_trigger",
          label: say("Retention trigger", "بداية الاحتفاظ"),
        },
        {
          key: "retention_period_days",
          label: say("Retention days", "مدة الاحتفاظ بالأيام"),
          kind: "number",
          min: 0,
        },
        {
          key: "disposal_method",
          label: say("Disposal method", "طريقة التصرف"),
          options: opts(look.data?.disposal_methods || []),
        },
        {
          key: "legal_exception_notes",
          label: say("Exception notes", "ملاحظات الاستثناء"),
          optional: true,
        },
        {
          key: "effective_from",
          label: say("Effective from", "يسري من"),
          kind: "date",
          optional: true,
        },
        {
          key: "effective_to",
          label: say("Effective until", "يسري حتى"),
          kind: "date",
          optional: true,
        },
        ...(editing
          ? [
              {
                key: "is_active",
                label: say("Active", "نشطة"),
                kind: "check" as const,
              },
            ]
          : []),
      ];
  return (
    <section className="staff-directory-body forms-stack forms-workspace governance-view">
      {holds && (
        <div className="forms-inline">
          <Pick
            label={say("Record type", "نوع السجل")}
            value={type}
            change={(v) => {
              change({ target_table: v });
              setTarget("");
              clear();
            }}
            options={opts(look.data?.hold_target_types || [])}
          />
          {type && (
            <>
              <input
                placeholder={say("Search record", "ابحث عن سجل")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Pick
                label={say("Record", "السجل")}
                value={target}
                change={(v) => {
                  setTarget(v);
                  change({ page: "1" });
                  clear();
                }}
                options={(targets.data?.items || []).map((t) => ({
                  value: t.id,
                  label: t.reference + " · " + t.worker_email,
                }))}
              />
            </>
          )}
          <Pick
            label={say("Status", "الحالة")}
            value={p.get("status") || ""}
            change={(v) => change({ status: v })}
            options={opts(look.data?.hold_statuses || [])}
          />
        </div>
      )}
      <button
        disabled={holds && !target}
        onClick={() => {
          setRelease(undefined);
          edit(null);
        }}
      >
        {holds
          ? say("Place hold", "فرض حفظ")
          : say("Add retention rule", "إضافة قاعدة احتفاظ")}
      </button>
      {(editing !== undefined || release) && (
        <>
          <Editor
            key={release?.id || editing?.id || "new"}
            fields={f}
            initial={
              editing
                ? Object.fromEntries(
                    Object.entries(editing).map(([k, v]) => [
                      k,
                      String(v ?? ""),
                    ]),
                  )
                : {}
            }
            label={
              release
                ? say("Confirm release", "تأكيد الرفع")
                : say("Save", "حفظ")
            }
            disabled={work.busy}
            submit={(v) =>
              void work.perform(async () => {
                if (holds) {
                  if (
                    !release &&
                    v.expires_at &&
                    Date.parse(v.expires_at) <= Date.now()
                  )
                    throw new ApiError(
                      "validation_error",
                      422,
                      0,
                      {},
                      undefined,
                      say(
                        "Choose a future expiry.",
                        "اختر وقت انتهاء مستقبلياً.",
                      ),
                    );
                  await write(
                    path + (release ? "/" + release.id + "/release" : ""),
                    "POST",
                    release
                      ? { reason: v.reason, row_version: release.row_version }
                      : {
                          reason: v.reason,
                          target_table: type,
                          target_record_id: target,
                          expires_at: iso(v.expires_at),
                        },
                    C.Hold,
                  );
                } else {
                  if (
                    !editing &&
                    !v.personal_data_category_id &&
                    !v.processing_activity_id
                  )
                    throw new ApiError(
                      "validation_error",
                      422,
                      0,
                      {},
                      undefined,
                      say(
                        "Choose a category or processing activity",
                        "حدد الفئة أو النشاط",
                      ),
                    );
                  if (
                    v.effective_from &&
                    v.effective_to &&
                    v.effective_to < v.effective_from
                  )
                    throw new ApiError(
                      "validation_error",
                      422,
                      0,
                      {},
                      undefined,
                      say(
                        "End date must follow or equal the start date.",
                        "يجب أن يساوي تاريخ النهاية تاريخ البداية أو يتبعه.",
                      ),
                    );
                  const body = {
                    retention_trigger: v.retention_trigger,
                    retention_period_days: Number(v.retention_period_days),
                    disposal_method: v.disposal_method,
                    legal_exception_notes: v.legal_exception_notes || null,
                    effective_from: v.effective_from || null,
                    effective_to: v.effective_to || null,
                  };
                  await write(
                    path + (editing ? "/" + editing.id : ""),
                    editing ? "PATCH" : "POST",
                    {
                      ...body,
                      ...(editing
                        ? {
                            row_version: editing.row_version,
                            is_active: v.is_active === "true",
                          }
                        : {
                            code:
                              "rule_" + crypto.randomUUID().replaceAll("-", ""),
                            personal_data_category_id:
                              v.personal_data_category_id || undefined,
                            processing_activity_id:
                              v.processing_activity_id || undefined,
                          }),
                    },
                    C.Rule,
                  );
                }
                clear();
              })
            }
          />
          <button onClick={clear}>{say("Cancel", "إلغاء")}</button>
        </>
      )}
      {holds ? (
        <Results q={list}>
          {(l) => (
            <>
              <Table
                head={[
                  say("Target", "السجل"),
                  say("Reason", "السبب"),
                  say("Status", "الحالة"),
                  say("Placed / expires", "بدء / انتهاء"),
                  say("Release", "رفع الحفظ"),
                ]}
                rows={l.items.map((h) => [
                  human(h.target_table),
                  h.reason,
                  human(h.status),
                  [h.placed_at, h.placed_by?.email, h.expires_at]
                    .filter(Boolean)
                    .join(" · "),
                  h.status === "active" ? (
                    <button
                      onClick={() => {
                        edit(undefined);
                        setRelease(h);
                      }}
                    >
                      {say("Release hold", "رفع الحفظ")}
                    </button>
                  ) : (
                    [
                      h.release_reason,
                      h.released_at,
                      h.released_by?.email,
                    ].join(" ")
                  ),
                ])}
              />
              <Pager
                total={l.pagination.total_items}
                pages={l.pagination.total_pages}
              />
            </>
          )}
        </Results>
      ) : (
        <Results q={rules}>
          {(l) => (
            <>
              <Table
                head={[
                  say("Trigger", "بداية الاحتفاظ"),
                  say("Scope", "النطاق"),
                  say("Days", "الأيام"),
                  say("Method", "الطريقة"),
                  say("Status", "الحالة"),
                ]}
                rows={l.items.map((r) => [
                  <button onClick={() => edit(r)}>
                    {r.retention_trigger}
                  </button>,
                  [r.personal_data_category, r.processing_activity]
                    .map((x) => local(x?.name_en, x?.name_ar))
                    .filter(Boolean)
                    .join(" · "),
                  r.retention_period_days,
                  human(r.disposal_method),
                  r.is_active
                    ? say("Active", "نشطة")
                    : say("Retired", "متوقفة"),
                ])}
              />
              <Pager
                total={l.pagination.total_items}
                pages={l.pagination.total_pages}
              />
            </>
          )}
        </Results>
      )}
      {work.error && <p role="alert">{work.error}</p>}
    </section>
  );
}

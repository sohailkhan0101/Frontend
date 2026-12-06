import {operations} from "../../assignments/data";
import { ArrowLeft, ChevronDown, ChevronRight, Search } from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { DirectoryFilterMenu } from "./DirectoryFilters";
import {
  LifecycleActions,
  PostingPanel,
  type PostingTab,
} from "./PostingActions";
import { Details } from "./Details";
import { JobPublication } from "./JobPublication";
import { readShift } from "./shiftPlan";
import { apiError } from "../../../api/client";
import { useId, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useSession } from "../../../stores/session";
import { authApi } from "../../../api/auth.api";
import { refreshAccess } from "../../../api/client";
import { guestPreview } from "../../../app/guestPreview";
import { Button } from "../../../components/ui/primitives";
import { displayDate } from "../../../utils/date-format";
import { FormMessage, useFormsText, useName } from "../forms/fields";
import { Pager } from "../forms/BankPicker";
import {
  draftFrom,
  live,
  size,
  filterFields,
  type DirectoryFilters,
  type Kind,
  type Entry,
} from "./data";
import { previewStore } from "./preview";
import { DraftEditor } from "./Editor";
import "./publishing.css";

function useTitle() {
  const t = useFormsText();
  return (row: Entry) =>
    t(
      row.name_en || row.title_en || row.role?.name_en || "",
      row.name_ar || row.title_ar || row.role?.name_ar || "",
    ) || t("Untitled draft", "مسودة بلا عنوان");
}
function useStatus() {
  const t = useFormsText();
  const labels: Record<string, string> = {
    draft: t("Draft", "مسودة"),
    scheduled: t("Scheduled", "مجدولة"),
    published: t("Published", "منشورة"),
    cancelled: t("Cancelled", "ملغاة"),
    archived: t("Archived", "مؤرشفة"),
  };
  return (value: string) => labels[value] ?? t("Unavailable", "غير متاح");
}
type DirectoryProps = {
  kind: Kind;
  preview: boolean;
  parent?: Entry;
  open: (id: string) => void;
  add: () => void;
};
function Directory({ kind, preview, parent, open, add }: DirectoryProps) {
  const t = useFormsText(),
    title = useTitle(),
    name = useName(),
    status = useStatus();
  const [params, setParams] = useSearchParams();
  const prefix = parent ? "child_" : "";
  const search = params.get(prefix + "search") ?? "",
    page = Math.max(1, Number(params.get(prefix + "page")) || 1);
  const filter = params.get(prefix + "status") || undefined;
  const filters: DirectoryFilters = {};
  if (kind === "jobs") {
    for (const k of filterFields) {
      const v = params.getAll(prefix + k);
      if (v.length) filters[k] = v;
    }
    const intake = params.get(prefix + "applications_open");
    if (intake) filters.applications_open = intake;
  }
  function change(key: string, values: string[]) {
    const next = new URLSearchParams(params);
    next.delete(prefix + key);
    if (key !== "page") next.delete(prefix + "page");
    for (const v of values) if (v) next.append(prefix + key, v);
    setParams(next, { replace: true });
  }
  const results = useQuery({
    queryKey: ["directory", kind, parent?.id, search, page, filter, filters],
    queryFn: () =>
      (preview ? previewStore : live).list(
        kind,
        search,
        page,
        parent?.id,
        filter,
        filters,
      ),
  });
  const event = kind === "events";
  const cols = event
    ? [t("Event", "الفعالية"), t("Industry", "القطاع"), t("Dates", "التواريخ")]
    : [t("Opportunity", "الفرصة"), t("Event", "الفعالية"), t("Role", "الدور")];
  const Heading = parent ? "h2" : "h1";
  return (
    <section className={parent ? "forms-stack posting-jobs" : "forms-stack"}>
      <header className="forms-between">
        <Heading>
          {event
            ? t("Events", "الفعاليات")
            : filter === "published"
              ? t("Published jobs", "الوظائف المنشورة")
              : t("Job opportunities", "فرص العمل")}
        </Heading>
        {(!parent ||
          !["cancelled", "archived"].includes(parent.publication_status)) && (
          <Button onClick={add}>
            {event
              ? t("Create event", "إنشاء فعالية")
              : t("Add job", "إضافة وظيفة")}
          </Button>
        )}
      </header>

      <label className="staff-search posting-search">
        <Search size={16} />
        <input
          type="search"
          aria-label={t("Search by name", "بحث بالاسم")}
          placeholder={t("Search by name", "بحث بالاسم")}
          value={search}
          onChange={(e) => {
            change("search", [e.target.value]);
          }}
        />
      </label>
      <DirectoryFilterMenu
        event={event}
        parent={!!parent}
        preview={preview}
        filters={filters}
        status={filter ?? ""}
        change={change}
      />
      {results.isPending && (
        <FormMessage>{t("Loading…", "جارٍ التحميل…")}</FormMessage>
      )}
      {results.isError && (
        <FormMessage error>
          {t("Could not load records.", "تعذر تحميل السجلات.")}{" "}
          <button onClick={() => void results.refetch()}>
            {t("Retry", "إعادة المحاولة")}
          </button>
        </FormMessage>
      )}
      {results.data && (
        <>
          <div className="forms-table-wrap">
            <table className="posting-table">
              <colgroup>
                {["36%", "24%", "25%", "15%"].map((w) => (
                  <col key={w} style={{ width: w }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {[...cols, t("Status", "الحالة")].map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.data.items.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        className="posting-link"
                        onClick={() => open(row.id)}
                      >
                        {title(row)}
                      </button>
                    </td>
                    <td>
                      {name((event ? row.industry : row.event) ?? {}) || "—"}
                    </td>
                    <td>
                      {event
                        ? [row.starts_on, row.ends_on]
                            .filter(Boolean)
                            .map((d) => displayDate(d!))
                            .join(" – ") || "—"
                        : name(row.role ?? {}) || "—"}
                    </td>
                    <td>{status(row.publication_status)}</td>
                  </tr>
                ))}
                {!results.data.items.length && (
                  <tr>
                    <td colSpan={4}>
                      {t("No matching records.", "لا توجد سجلات مطابقة.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager
            page={page}
            size={size}
            total={results.data.pagination.total_items}
            onChange={(v) => change("page", [String(v)])}
          />
        </>
      )}
    </section>
  );
}

type Screen = {
  kind: Kind;
  id?: string;
  editing?: boolean;
  parent?: Entry;
};
function Workspace({
  kind,
  preview,
  canPublish,canHire,canRoster,canReport,
}: {
  kind: Kind;
  preview: boolean;
  canPublish: boolean;canHire:boolean;canRoster:boolean;canReport:boolean;
}) {
  const t = useFormsText(),
    title = useTitle(),
    status = useStatus(),
    cache = useQueryClient();
  const location = useLocation(),
    navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const store = preview ? previewStore : live;
  const parentId = params.get("parent");
  const parentQuery = useQuery({
    queryKey: ["posting", "events", parentId],
    enabled: !!parentId,
    queryFn: () => store.detail("events", parentId!),
  });
  const screen: Screen = {
    kind: params.get("recordKind") === "jobs" ? "jobs" : kind,
    id: params.get("record") || undefined,
    editing: params.get("edit") === "1",
    parent: parentQuery.data,
  };
  const tab = params.get("panel") as PostingTab | null;
  const go = (next: Screen, replace = false, panel?: PostingTab) => {
    const q = new URLSearchParams(location.search);
    for (const k of ["recordKind", "record", "edit", "parent", "panel"])
      q.delete(k);
    if (next.kind !== kind) q.set("recordKind", next.kind);
    if (next.id) q.set("record", next.id);
    if (next.editing) q.set("edit", "1");
    if (next.parent) q.set("parent", next.parent.id);
    if (panel) q.set("panel", panel);
    navigate(
      { pathname: location.pathname, search: q.toString() },
      { replace, state: { postingNavigation: true } },
    );
  };
  const [revision, setRevision] = useState(0);
  const [jobsOpen, setJobsOpen] = useState(false);
  const jobsId = useId();
  const detail = useQuery({
    queryKey: ["posting", screen.kind, screen.id],
    enabled: !!screen.id,
    queryFn: () => store.detail(screen.kind, screen.id!),
  });
  const row = detail.data;
  const rosterEvent = screen.kind === "jobs" && canRoster && row?.publication_status === "published" ? row.event?.id : undefined;
  const coverage = useQuery({queryKey:["assignment-coverage", rosterEvent],enabled:!!rosterEvent,
    queryFn:()=>operations.roster(rosterEvent!)});
  const rosterJob = coverage.data?.jobs.find(j=>j.job_id===row?.id);
  const rosterPath = rosterEvent ? "/admin/assignments?event="+encodeURIComponent(rosterEvent) : undefined;
  const staffedDates = coverage.isSuccess
    ? rosterJob?.workers.flatMap(worker => worker.occurrence_id ? [worker.occurrence_id] : []) ?? []
    : undefined;
  const back = () =>
    location.state?.postingNavigation
      ? navigate(-1)
      : go(
          tab || (screen.editing && row)
            ? { ...screen, editing: false }
            : { kind },
          true,
        );
  const terminal =
    !!row && ["archived", "cancelled"].includes(row.publication_status);
  const crumbs: { label: string; screen: Screen }[] = [
    {
      label:
        kind === "events"
          ? t("Events", "الفعاليات")
          : t("Job opportunities", "فرص العمل"),
      screen: { kind },
    },
  ];
  if (screen.parent)
    crumbs.push({
      label: title(screen.parent),
      screen: { kind: "events", id: screen.parent.id },
    });
  if (row)
    crumbs.push({
      label: title(row),
      screen: { ...screen, editing: false },
    });
  if (screen.editing && !terminal)
    crumbs.push({
      label: screen.id
        ? t("Edit", "تحرير")
        : screen.kind === "jobs"
          ? t("Add job", "إضافة وظيفة")
          : t("Create event", "إنشاء فعالية"),
      screen,
    });
  const nav = (
    <div className="tax-path">
      <button type="button" className="tax-back posting-link" onClick={back}>
        <ArrowLeft size={15} />
        {t("Back", "رجوع")}
      </button>
      <nav aria-label={t("Breadcrumb", "مسار التنقل")}>
        <ol>
          {crumbs.map((c, i) => (
            <li key={i}>
              {i > 0 && <ChevronRight size={13} />}
              {i === crumbs.length - 1 ? (
                <span aria-current="page">{c.label}</span>
              ) : (
                <button className="posting-link" onClick={() => go(c.screen)}>
                  {c.label}
                </button>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
  if ((parentId && !parentQuery.data) || (screen.id && !row))
    return (
      <div>
        {nav}
        <FormMessage error={detail.isError || parentQuery.isError}>
          {detail.isError || parentQuery.isError
            ? t("Could not open this record.", "تعذر فتح السجل.")
            : t("Loading…", "جارٍ التحميل…")}{" "}
        </FormMessage>
      </div>
    );
  if (screen.editing && !terminal)
    return (
      <>
        {nav}
        <DraftEditor
          key={screen.kind + revision}
          kind={screen.kind}
          rosterPath={rosterPath}
          staffedDates={staffedDates}
          entry={row}
          parent={screen.parent}
          preview={preview}
          canPublish={canPublish}
          onClose={back}
          onReload={async () => {
            const res = await detail.refetch();
            if (res.isSuccess) setRevision((v) => v + 1);
          }}
          onCreated={(created) => {
            cache.setQueryData(["posting", screen.kind, created.id], created);
            go({ ...screen, id: created.id, editing: true }, true);
          }}
          onSave={(saved) => {
            cache.setQueryData(["posting", screen.kind, saved.id], saved);
            void cache.invalidateQueries({ queryKey: ["directory"] });
            void cache.invalidateQueries({
              queryKey: ["event-choices", "event_id"],
            });
            if (row) back();
            else go({ ...screen, id: saved.id, editing: false }, true);
          }}
        />
      </>
    );
  const directory = (list: Kind, parent?: Entry) => (
    <Directory
      key={list + parent?.id}
      kind={list}
      parent={parent}
      preview={preview}
      add={() => go({ kind: list, editing: true, parent })}
      open={(id) => go({ kind: list, id, parent })}
    />
  );
  if (!row)
    return (
      <div className="forms-workspace forms-stack">
        <div className="tax-path">
          <Link to="/admin" className="tax-back">
            <ArrowLeft size={15} />
            {t("Back", "رجوع")}
          </Link>
          <Link to="/admin">{t("Administration", "الإدارة")}</Link>
          <ChevronRight size={13} />
          <span>{crumbs[0].label}</span>
        </div>
        {directory(kind)}
      </div>
    );
  const event = screen.kind === "events";
  return (
    <div className="forms-workspace forms-stack">
      {nav}
      <header className="admin-staff-heading tax-heading">
        <div className="tax-title">
          <h1>{title(row)}</h1>
          {!terminal && !tab && (
            <Button onClick={() => go({ ...screen, editing: true })}>
              {t("Edit", "تحرير")}
            </Button>
          )}
        </div>
      </header>
      {!event &&
      tab &&
      ["preview", "forms", "changes", "history"].includes(tab) ? (
        <PostingPanel
          key={row.id + tab}
          tab={tab}
          row={row}
          preview={preview}
          readOnly={terminal}
        />
      ) : (
        <>
          {canReport && <Link className="text-link" to={"/admin/reports?"+new URLSearchParams(event?{event:row.id}:Object.fromEntries([["job",row.id],["event",row.event?.id||""]].filter(([,v])=>v)))}>{t("Operations report","تقرير العمليات")}</Link>}
          {canRoster && (event || row.event?.id) && <Link className="text-link" to={"/admin/assignments?event="+encodeURIComponent(event?row.id:row.event!.id)}>{t("View roster","عرض الجدول")}</Link>}
          {!event && canHire && <Link className="text-link" to={"/admin/applications?job="+row.id}>{t("Applicants & invitations","المتقدمون والدعوات")}</Link>}
          <Details
            row={row}
            event={event}
            status={status(row.publication_status)}
          />
          {!event && (
            <div className="forms-inline">
              {(
                [
                  ["preview", t("Worker preview", "معاينة العامل")],
                  ["forms", t("Application questions", "أسئلة التقديم")],
                  ["history", t("Status history", "سجل الحالات")],
                  ["changes", t("Record changes", "تغييرات السجل")],
                ] as const
              ).map(([panel, label]) => (
                <Button
                  key={panel}
                  variant="secondary"
                  onClick={() => go(screen, false, panel)}
                >
                  {label}
                </Button>
              ))}
            </div>
          )}
          {canPublish && (
            <LifecycleActions
              key={row.id}
              row={row}
              useStaffingCancel={!!rosterPath && (!coverage.isSuccess || !!rosterJob?.workers.length)}
              kind={screen.kind}
              preview={preview}
              reload={() => detail.refetch()}
              saved={(updated) => {
                cache.setQueryData(["posting", screen.kind, row.id], updated);
                void cache.invalidateQueries({ queryKey: ["directory"] });
                void cache.invalidateQueries({ queryKey: ["event-choices"] });
              }}
            />
          )}
          {!event &&
            canPublish &&
            ["draft", "scheduled"].includes(row.publication_status) && (
              <DetailsPublication
                key={row.id}
                job={row}
                preview={preview}
                reload={() => detail.refetch()}
                saved={(updated) => {
                  cache.setQueryData(["posting", "jobs", row.id], updated);
                  void cache.invalidateQueries({ queryKey: ["directory"] });
                }}
              />
            )}
          {event && (
            <>
              <div>
                <Button
                  variant="secondary"
                  aria-expanded={jobsOpen}
                  aria-controls={jobsId}
                  onClick={() => setJobsOpen((open) => !open)}
                >
                  {jobsOpen
                    ? t("Hide jobs", "إخفاء الوظائف")
                    : t("See jobs", "عرض الوظائف")}
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    style={{
                      transform: jobsOpen ? "rotate(180deg)" : undefined,
                    }}
                  />
                </Button>
              </div>
              <div id={jobsId} hidden={!jobsOpen}>
                {jobsOpen && directory("jobs", row)}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function DetailsPublication({
  job,
  preview,
  reload,
  saved,
}: {
  job: Entry;
  preview: boolean;
  reload: () => Promise<{ isSuccess: boolean }>;
  saved: (job: Entry) => void;
}) {
  const t = useFormsText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function publish(at?: string, reason?: string) {
    setBusy(true);
    setError("");
    try {
      saved(await (preview ? previewStore : live).publishJob(job, at, reason));
    } catch (e) {
      setError(
        apiError(e).safeMessage ||
          t(
            "Could not publish. Reload the job to retry.",
            "تعذر النشر. أعد تحميل الوظيفة للمحاولة مجددًا.",
          ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="forms-stack forms-card">
      <h2>{t("Publish opportunity", "نشر الفرصة")}</h2>
      {error && (
        <FormMessage error>
          {error}{" "}
          <button
            type="button"
            onClick={async () => {
              if ((await reload()).isSuccess) setError("");
            }}
          >
            {t("Reload", "إعادة التحميل")}
          </button>
        </FormMessage>
      )}
      <div className="forms-inline">
        <JobPublication
          data={draftFrom(job)}
          groups={job.shifts?.map(readShift) ?? []}
          preview={preview}
          disabled={busy || !!error}
          onPublish={publish}
        />
      </div>
    </section>
  );
}

function Access({ kind, anonymous }: { kind: Kind; anonymous: boolean }) {
  const preview = guestPreview && anonymous,
    t = useFormsText();
  const access = useQuery({
    queryKey: ["permission"],
    enabled: !preview,
    queryFn: async () => {
      if (anonymous) await refreshAccess();
      return authApi.me();
    },
  });
  if (!preview && !access.data?.permissions.includes("job.manage"))
    return (
      <FormMessage>
        {access.isFetching
          ? t("Loading…", "جارٍ التحميل…")
          : t(
              "Event management access is required.",
              "تحتاج إلى صلاحية إدارة الفعاليات.",
            )}
      </FormMessage>
    );
  return (
    <Workspace
      kind={kind}
      preview={preview}
      canReport={preview||!!access.data?.permissions.includes("operational_report.read")}
      canRoster={preview||!!access.data?.permissions.includes("assignment.manage")}
      canHire={preview||!!access.data?.permissions.some(p=>["invitation.send","application.review","application.select"].includes(p))}
      canPublish={preview || !!access.data?.permissions.includes("job.publish")}
    />
  );
}
function SessionView({ kind, anonymous }: { kind: Kind; anonymous: boolean }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Access kind={kind} anonymous={anonymous} />
    </QueryClientProvider>
  );
}
export function Publishing({ kind }: { kind: Kind }) {
  const session = useSession();
  return (
    <SessionView
      key={session.kind === "anonymous" ? "guest" : session.token}
      kind={kind}
      anonymous={session.kind === "anonymous"}
    />
  );
}

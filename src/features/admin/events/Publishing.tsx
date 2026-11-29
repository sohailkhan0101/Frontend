import { ArrowLeft, ChevronDown, ChevronRight, Search } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
import { AttachedForms } from "../forms/Attachments";
import { draftFrom, live, size, type Kind, type Entry } from "./data";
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
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const results = useQuery({
    queryKey: ["directory", kind, parent?.id, search, page],
    queryFn: () =>
      (preview ? previewStore : live).list(kind, search, page, parent?.id),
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
            : t("Job opportunities", "فرص العمل")}
        </Heading>
        <Button onClick={add}>
          {event
            ? t("Create event", "إنشاء فعالية")
            : t("Add job", "إضافة وظيفة")}
        </Button>
      </header>
      <label className="staff-search posting-search">
        <Search size={16} />
        <input
          type="search"
          aria-label={t("Search by name", "بحث بالاسم")}
          placeholder={t("Search by name", "بحث بالاسم")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </label>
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
            onChange={setPage}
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
  forms?: boolean;
  parent?: Entry;
};
function Workspace({
  kind,
  preview,
  canPublish,
}: {
  kind: Kind;
  preview: boolean;
  canPublish: boolean;
}) {
  const t = useFormsText(),
    title = useTitle(),
    status = useStatus(),
    cache = useQueryClient();
  const location = useLocation(),
    navigate = useNavigate();
  const screen: Screen = location.state?.posting ?? { kind };
  const go = (next: Screen, replace = false) =>
    navigate(location.pathname + location.search, {
      state: { posting: next },
      replace,
    });
  const [revision, setRevision] = useState(0);
  const [jobsOpen, setJobsOpen] = useState(false);
  const jobsId = useId();
  const store = preview ? previewStore : live;
  const detail = useQuery({
    queryKey: ["posting", screen.kind, screen.id],
    enabled: !!screen.id,
    queryFn: () => store.detail(screen.kind, screen.id!),
  });
  const row = detail.data;
  const back = () => navigate(-1);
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
      screen: { ...screen, editing: false, forms: false },
    });
  if (screen.forms || screen.editing)
    crumbs.push({
      label: screen.forms
        ? t("Question forms", "نماذج الأسئلة")
        : screen.id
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
  if (screen.id && !row)
    return (
      <div>
        {nav}
        <FormMessage error={detail.isError}>
          {detail.isError
            ? t("Could not open this record.", "تعذر فتح السجل.")
            : t("Loading…", "جارٍ التحميل…")}{" "}
        </FormMessage>
      </div>
    );
  if (screen.editing)
    return (
      <>
        {nav}
        <DraftEditor
          key={screen.kind + screen.id + revision}
          kind={screen.kind}
          entry={row}
          parent={screen.parent}
          preview={preview}
          canPublish={canPublish}
          onClose={back}
          onReload={async () => {
            const res = await detail.refetch();
            if (res.isSuccess) setRevision((v) => v + 1);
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
          <h1>
            {screen.forms ? t("Question forms", "نماذج الأسئلة") : title(row)}
          </h1>
          {!screen.forms && (
            <div className="forms-inline">
              {!event && (
                <Button
                  variant="secondary"
                  onClick={() => go({ ...screen, forms: true })}
                >
                  {t("Question forms", "نماذج الأسئلة")}
                </Button>
              )}
              <Button onClick={() => go({ ...screen, editing: true })}>
                {t("Edit", "تحرير")}
              </Button>
            </div>
          )}
        </div>
      </header>
      {screen.forms ? (
        <AttachedForms
          target={{ scope: "job", id: row.id, label: title(row) }}
        />
      ) : (
        <>
          <Details
            row={row}
            event={event}
            status={status(row.publication_status)}
          />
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
  async function publish(at?: string) {
    setBusy(true);
    setError("");
    try {
      saved(await (preview ? previewStore : live).publishJob(job, at));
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

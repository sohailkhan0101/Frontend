import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Dialog } from "../../../components/ui/primitives";
import { apiError } from "../../../api/client";
import { FormMessage, useFormsText } from "../forms/fields";
import { Pager } from "../forms/BankPicker";
import { PublicJobDetail } from "../../jobs/PublicJobDetail";
import { AttachedForms } from "../forms/Attachments";
import { live, size, type Entry, type Kind, type Lifecycle } from "./data";
import { previewStore } from "./preview";

export type PostingTab = "forms" | "preview" | "history" | "changes";
export function PostingPanel({
  tab,
  row,
  preview,
  readOnly,
}: {
  tab: PostingTab;
  row: Entry;
  preview: boolean;
  readOnly: boolean;
}) {
  const t = useFormsText(),
    store = preview ? previewStore : live;
  const [page, setPage] = useState(1);
  const worker = useQuery({
    queryKey: ["worker-preview", row.id, row.row_version],
    enabled: tab === "preview",
    queryFn: () => store.workerPreview(row.id),
  });
  const history = useQuery({
    queryKey: ["posting-history", row.id, row.row_version],
    enabled: tab === "history",
    queryFn: () => store.history(row.id),
  });
  const changes = useQuery({
    queryKey: ["posting-changes", row.id, row.row_version, page],
    enabled: tab === "changes",
    queryFn: () => store.changes(row.id, page),
  });
  if (tab === "forms")
    return (
      <AttachedForms
        readOnly={readOnly}
        target={{
          scope: "job",
          id: row.id,
          label: t(row.title_en ?? "", row.title_ar ?? ""),
        }}
      />
    );
  const active =
    tab === "preview" ? worker : tab === "history" ? history : changes;
  if (active.isError)
    return (
      <FormMessage error>
        {apiError(active.error).safeMessage ||
          t("Unable to load this section.", "تعذر تحميل هذا القسم.")}{" "}
        <button onClick={() => void active.refetch()}>
          {t("Retry", "إعادة المحاولة")}
        </button>
      </FormMessage>
    );
  if (active.isPending)
    return <FormMessage>{t("Loading…", "جارٍ التحميل…")}</FormMessage>;
  if (tab === "preview")
    return worker.data ? (
      <PublicJobDetail sample={worker.data} readOnly />
    ) : null;
  function affected(id: string, type: string) {
    if (id === row.id) return t(row.title_en ?? "", row.title_ar ?? "");
    for (const shift of row.shifts ?? []) {
      if (shift.id === id)
        return t(shift.name_en, shift.name_ar ?? shift.name_en);
      const occurrence = shift.occurrences.find((o) => o.id === id);
      if (occurrence)
        return [
          t(shift.name_en, shift.name_ar ?? shift.name_en),
          new Date(occurrence.starts_at).toLocaleString(t("en", "ar"), {
            timeZone: "Asia/Riyadh",
          }),
        ].join(" · ");
    }
    const related = [...(row.skills ?? []), ...(row.nationalities ?? [])].find(
      (o) => o.id === id,
    );
    return related
      ? t(related.name_en, related.name_ar ?? related.name_en)
      : type.replaceAll("_", " ");
  }
  const entries = tab === "history" ? history.data : changes.data?.items;
  return (
    <section className="forms-stack forms-card">
      <h2>
        {tab === "history"
          ? t("Status history", "سجل الحالات")
          : t("Record changes", "تغييرات السجل")}
      </h2>
      {!entries?.length && (
        <p>{t("No records to display.", "لا توجد سجلات.")}</p>
      )}
      {entries?.map((entry, i) => (
        <div key={i} className="forms-stack">
          <strong>
            {"fields" in entry
              ? [
                  affected(entry.record_id, entry.record_type),
                  entry.operation,
                  ...entry.fields.map((f) => f.replace(/_ids?$/, "")),
                ]
                  .join(" · ")
                  .replaceAll("_", " ")
              : [entry.status_dimension, entry.from_status, entry.to_status]
                  .filter(Boolean)
                  .join(" → ")
                  .replaceAll("_", " ")}
          </strong>
          <span>
            {[
              new Date(entry.changed_at).toLocaleString(t("en", "ar"), {
                timeZone: "Asia/Riyadh",
              }),
              entry.actor_email ||
                ("changed_by_user_id" in entry && entry.changed_by_user_id
                  ? t("Staff member", "موظف")
                  : ""),
              entry.reason,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
      ))}
      {tab === "changes" && changes.data && (
        <Pager
          page={page}
          size={size}
          total={changes.data.pagination.total_items}
          onChange={setPage}
        />
      )}
    </section>
  );
}

export function LifecycleActions({
  row,
  kind,
  preview,
  saved,
  reload, useStaffingCancel=false,
}: {
  row: Entry;
  kind: Kind;
  preview: boolean;
  saved: (row: Entry) => void;
  reload: () => Promise<{ isSuccess: boolean }>;
  useStaffingCancel?:boolean;
}) {
  const t = useFormsText(),
    store = preview ? previewStore : live,
    status = row.publication_status;
  const labels: Record<Lifecycle, string> = {
    publish: t("Publish event", "نشر الفعالية"),
    unschedule: t("Withdraw schedule", "إلغاء الجدولة"),
    cancel: t("Cancel posting", "إلغاء الإعلان"),
    archive: t("Archive", "أرشفة"),
    automatic: t("Resume automatic intake", "استئناف التقديم التلقائي"),
    paused: t("Pause applications", "إيقاف التقديم مؤقتًا"),
    closed: t("Close applications", "إغلاق التقديم"),
  };
  const [action, setAction] = useState<Lifecycle>(),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [page, setPage] = useState(1);
  const children = useQuery({
    queryKey: ["affected-jobs", row.id, page],
    enabled: kind === "events" && (action === "cancel" || action === "archive"),
    queryFn: () => store.list("jobs", "", page, row.id),
  });
  const actions: Lifecycle[] = [];
  if (kind === "events" && status === "draft") actions.push("publish");
  if (kind === "jobs" && status === "scheduled") actions.push("unschedule");
  if (kind === "jobs" && status === "published")
    for (const value of ["automatic", "paused", "closed"] as const) {
      if (value !== (row.application_control ?? "automatic"))
        actions.push(value);
    }
  if (!useStaffingCancel && ["published", "draft", "scheduled"].includes(status))
    actions.push("cancel");
  if (status !== "archived") actions.push("archive");
  async function confirm() {
    if (!action || busy || error) return;
    setBusy(true);
    try {
      saved(await store.transition(kind, row, action, reason));
      setAction(undefined);
    } catch (e) {
      setError(
        apiError(e).safeMessage ||
          t(
            "Could not complete the change. Reload the saved record.",
            "تعذر إتمام التغيير. أعد تحميل السجل.",
          ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="forms-inline">
      {actions.map((a) => (
        <Button
          key={a}
          variant="secondary"
          disabled={busy || !!error}
          onClick={() => {
            setAction(a);
            setReason("");
            setPage(1);
          }}
        >
          {labels[a]}
        </Button>
      ))}
      {error && (
        <FormMessage error>
          {error}{" "}
          <button
            onClick={async () => {
              if ((await reload()).isSuccess) {
                setError("");
                setAction(undefined);
              }
            }}
          >
            {t("Reload", "إعادة التحميل")}
          </button>
        </FormMessage>
      )}
      {action && !error && (
        <Dialog
          open
          title={labels[action]}
          onClose={() => {
            if (!busy) setAction(undefined);
          }}
        >
          <div className="forms-stack">
            <strong>
              {t(
                row.title_en || row.name_en || "",
                row.title_ar || row.name_ar || "",
              )}
            </strong>
            {kind === "events" && action !== "publish" && (
              <>
                <p>
                  {t(
                    "Jobs under this event will leave public discovery.",
                    "لن تظهر وظائف هذه الفعالية للعامة.",
                  )}
                </p>
                {children.isError && (
                  <button onClick={() => void children.refetch()}>
                    {t("Retry loading jobs", "إعادة تحميل الوظائف")}
                  </button>
                )}
                {children.data && (
                  <>
                    <ul>
                      {children.data.items.map((j) => (
                        <li key={j.id}>
                          {t(j.title_en ?? "", j.title_ar ?? "")}
                        </li>
                      ))}
                    </ul>
                    <Pager
                      page={page}
                      size={size}
                      total={children.data.pagination.total_items}
                      onChange={setPage}
                    />
                  </>
                )}
              </>
            )}
            <label className="forms-field">
              {t("Reason (optional)", "السبب (اختياري)")}
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="forms-inline">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setAction(undefined)}
              >
                {t("Back", "رجوع")}
              </Button>
              <Button
                disabled={
                  busy ||
                  (kind === "events" && action !== "publish" && !children.data)
                }
                onClick={() => void confirm()}
              >
                {t("Confirm", "تأكيد")}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

import { useState } from "react";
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
import { FormMessage, Text, useFormsText, useName } from "../forms/fields";
import { Pager } from "../forms/BankPicker";
import { AttachedForms } from "../forms/Attachments";
import { live, size, type Kind, type Entry } from "./data";
import { previewStore } from "./preview";
import { DraftEditor } from "./Editor";
import "./publishing.css";

function useTitle() {
  const t = useFormsText(),
    name = useName();
  return (row: Entry) =>
    name(row) ||
    (row.role && name(row.role)) ||
    t("Untitled draft", "مسودة بلا عنوان");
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
    <section className="forms-stack">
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
      <Text
        type="search"
        label={t("Search by name", "بحث بالاسم")}
        value={search}
        onChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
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
            onChange={setPage}
          />
        </>
      )}
    </section>
  );
}

type Screen = { kind: Kind; id?: string; editing?: boolean; parent?: Entry };
function Workspace({ kind, preview }: { kind: Kind; preview: boolean }) {
  const t = useFormsText(),
    title = useTitle(),
    name = useName(),
    status = useStatus(),
    cache = useQueryClient();
  const [screen, go] = useState<Screen>({ kind });
  const [revision, setRevision] = useState(0);
  const store = preview ? previewStore : live;
  const detail = useQuery({
    queryKey: ["posting", screen.kind, screen.id],
    enabled: !!screen.id,
    queryFn: () => store.detail(screen.kind, screen.id!),
  });
  const row = detail.data;
  const back = () =>
    go(screen.parent ? { kind: "events", id: screen.parent.id } : { kind });
  if (screen.id && !row)
    return (
      <FormMessage error={detail.isError}>
        {detail.isError
          ? t("Could not open this record.", "تعذر فتح السجل.")
          : t("Loading…", "جارٍ التحميل…")}{" "}
        <button onClick={back}>{t("Back", "رجوع")}</button>
      </FormMessage>
    );
  if (screen.editing)
    return (
      <DraftEditor
        key={screen.kind + screen.id + revision}
        kind={screen.kind}
        entry={row}
        parent={screen.parent}
        preview={preview}
        onClose={() => (row ? go({ ...screen, editing: false }) : back())}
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
          go({ ...screen, id: saved.id, editing: false });
        }}
      />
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
  if (!row) return <div className="forms-workspace">{directory(kind)}</div>;
  const event = screen.kind === "events";
  const facts = [
    [t("Status", "الحالة"), status(row.publication_status)],
    [
      event ? t("Industry", "القطاع") : t("Event", "الفعالية"),
      name((event ? row.industry : row.event) ?? {}),
    ],
    [
      event
        ? t("Event type", "نوع الفعالية")
        : t("Occupational role", "الدور المهني"),
      name((event ? row.event_type : row.role) ?? {}),
    ],
    [
      t("Location", "الموقع"),
      [row.city, row.region, row.country]
        .filter((x) => !!x)
        .map((x) => name(x!))
        .join(" · "),
    ],
    [
      t("Venue", "المكان"),
      t(String(row.venue_name_en ?? ""), String(row.venue_name_ar ?? "")),
    ],
    ...(event
      ? [
          [
            t("Dates", "التواريخ"),
            [row.starts_on, row.ends_on]
              .filter(Boolean)
              .map((d) => displayDate(d!))
              .join(" – "),
          ],
        ]
      : [
          [t("Skills", "المهارات"), row.skills?.map(name).join(" · ")],
          [
            t("Applicable nationalities", "الجنسيات المناسبة"),
            row.nationalities?.map(name).join(" · "),
          ],
        ]),
  ];
  return (
    <div className="forms-workspace forms-stack">
      <button className="posting-link" onClick={back}>
        {screen.parent
          ? title(screen.parent)
          : kind === "events"
            ? t("All events", "كل الفعاليات")
            : t("All opportunities", "كل الفرص")}
      </button>
      <header className="forms-between">
        <h1>{title(row)}</h1>
        <Button onClick={() => go({ ...screen, editing: true })}>
          {t("Edit", "تحرير")}
        </Button>
      </header>
      <dl className="forms-card posting-facts">
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {event && directory("jobs", row)}
      {!event && preview === guestPreview && (
        <AttachedForms
          key={row.id}
          target={{ scope: "job", id: row.id, label: title(row) }}
        />
      )}
    </div>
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
  return <Workspace kind={kind} preview={preview} />;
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

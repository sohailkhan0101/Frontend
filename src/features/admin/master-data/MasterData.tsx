import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Edit3,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { apiError } from "../../../api/client";
import { guestPreview } from "../../../app/guestPreview";
import { useSession } from "../../../stores/session";
import { usePreferences } from "../../../stores/preferences";
import { Button, Dialog } from "../../../components/ui/primitives";
import {
  masterDataApi,
  masterResources,
  type MasterRecord,
  type MasterResource,
} from "./api";
import { AdminPagination } from "../AdminPagination";
import { Select } from "../../../components/ui/Select";

import { canonicalChoices, writable, changedFields } from "./keys";

const names: Record<MasterResource, [string, string]> = {
  languages: ["Languages", "اللغات"],
  "education-levels": ["Education levels", "المستويات التعليمية"],
  "experience-levels": ["Experience levels", "مستويات الخبرة"],
  banks: ["Banks", "البنوك"],
  currencies: ["Currencies", "العملات"],
  "identity-document-types": ["Identity document types", "أنواع وثائق الهوية"],
  "document-types": ["Upload document types", "أنواع مستندات الرفع"],
};
type DocumentFormat = Awaited<ReturnType<typeof masterDataApi.formats>>[number];

const previewFormats: DocumentFormat[] = [
  { label: "PDF", mime_type: "application/pdf" },
  {
    label: "DOCX",
    mime_type:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  { label: "JPEG", mime_type: "image/jpeg" },
  { label: "PNG", mime_type: "image/png" },
];

function formatNames(value: unknown, formats: DocumentFormat[], ar: boolean) {
  if (!Array.isArray(value) || value.length === 0) return "—";
  const labels = value.map((mime) => {
    const match =
      formats.find((format) => format.mime_type === mime) ??
      previewFormats.find((format) => format.mime_type === mime);
    return match?.label ?? (ar ? "صيغة غير مدرجة" : "Unlisted format");
  });
  return labels.join(ar ? "، " : ", ");
}

const previewRows: Record<MasterResource, MasterRecord[]> = {
  languages: [
    {
      id: "language-1",
      row_version: 1,
      name_en: "Arabic",
      name_ar: "العربية",
      iso_code: "ar",
      is_active: true,
      is_deleted: false,
    },
  ],
  "education-levels": [
    {
      id: "education-1",
      row_version: 1,
      name_en: "Bachelor's degree",
      name_ar: "درجة البكالوريوس",
      code: "bachelor",
      is_active: true,
      is_deleted: false,
    },
  ],
  "experience-levels": [
    {
      id: "experience-1",
      row_version: 1,
      name_en: "Intermediate",
      name_ar: "متوسط",
      code: "intermediate",
      is_active: true,
      is_deleted: false,
    },
  ],
  banks: [
    {
      id: "bank-1",
      row_version: 1,
      name_en: "Example Bank",
      name_ar: "البنك النموذجي",
      code: "example-bank",
      country: { name_en: "Saudi Arabia", name_ar: "المملكة العربية السعودية" },
      is_active: true,
      is_deleted: false,
    },
  ],
  currencies: [
    {
      id: "currency-1",
      row_version: 1,
      name_en: "Saudi Riyal",
      name_ar: "الريال السعودي",
      code: "SAR",
      minor_unit_digits: 2,
      is_active: true,
      is_deleted: false,
    },
  ],
  "identity-document-types": [
    {
      id: "identity-1",
      row_version: 1,
      name_en: "National ID",
      name_ar: "الهوية الوطنية",
      code: "national_id",
      applies_to: "citizen",
      requires_expiry: false,
      is_active: true,
      is_deleted: false,
    },
  ],
  "document-types": [
    {
      id: "document-1",
      row_version: 1,
      name_en: "IBAN certificate",
      name_ar: "شهادة الآيبان",
      code: "iban_certificate",
      allowed_mime_types: ["application/pdf"],
      requires_expiry: false,
      max_size_bytes: 921600,
      is_active: true,
      is_deleted: false,
    },
  ],
};
const label = (row: MasterRecord, locale: string) =>
  String(row[locale === "ar" ? "name_ar" : "name_en"] || row.name_en || "—");
function masterError(error: unknown) {
  const failure = apiError(error);
  if (failure.status === 403)
    window.dispatchEvent(new Event("admin-access-changed"));
  return failure;
}
const input = (row: MasterRecord, key: string) => String(row[key] ?? "");

export function MasterData() {
  const [params] = useSearchParams();
  const raw = params.get("view") as MasterResource;
  const resource = masterResources.includes(raw) ? raw : "languages";
  return <Directory key={resource} resource={resource} />;
}

function Directory({ resource }: { resource: MasterResource }) {
  const auth = useSession();
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const [params, setParams] = useSearchParams();
  const record = params.get("record");
  const listUrl = "?view=" + resource;
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [revision, refresh] = useState(0);
  const preview = guestPreview && auth.kind === "anonymous";
  const [rows, setRows] = useState<MasterRecord[]>([]);
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [countries, setCountries] = useState<MasterRecord[]>([]);
  const [formats, setFormats] = useState<DocumentFormat[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<MasterRecord | null>(null);
  const [inspect, setInspect] = useState<MasterRecord | null>(null);
  const [removing, setRemoving] = useState<MasterRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [lookupError, setLookupError] = useState(false);
  const [lookupRevision, retryLookup] = useState(0);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const title = names[resource][ar ? 1 : 0];

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    setInspect(null);
    async function read() {
      if (record) {
        const data = preview
          ? previewRows[resource].find((row) => row.id === record)
          : await masterDataApi.inspect(resource, record);
        if (!data) throw new Error();
        if (active) setInspect({ ...data, id: record } as MasterRecord);
      } else {
        const result = preview
          ? previewRows[resource].filter((row) =>
              [row.name_en, row.name_ar].some((v) =>
                String(v).toLowerCase().includes(query.trim().toLowerCase()),
              ),
            )
          : await masterDataApi.list(resource, {
              search: query.trim() || undefined,
              country_id: (resource === "banks" && country) || undefined,
            });
        if (active)
          setRows(
            result.map((row) => ({
              ...row,
              id: row.id ?? row.code,
            })) as MasterRecord[],
          );
      }
    }
    const timer = window.setTimeout(
      () => {
        void read()
          .catch((e) => {
            if (active)
              setError(
                masterError(e).safeMessage ||
                  (ar ? "تعذّر تحميل البيانات." : "Unable to load records."),
              );
          })
          .finally(() => {
            if (active) setBusy(false);
          });
      },
      record ? 0 : 180,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [resource, preview, query, country, record, revision, ar]);
  useEffect(() => {
    let current = true;
    setLookupError(false);
    if (!preview && resource === "banks") {
      void masterDataApi
        .countries()
        .then((result) => {
          if (current)
            setCountries(
              result.countries.filter(
                (c) => c.is_active !== false,
              ) as MasterRecord[],
            );
        })
        .catch(() => {
          if (current) setLookupError(true);
        });
    } else if (resource === "document-types") {
      if (preview) setFormats(previewFormats);
      else
        void masterDataApi
          .formats()
          .then((result) => {
            if (current) setFormats(result);
          })
          .catch(() => {
            if (current) setLookupError(true);
          });
    }
    return () => {
      current = false;
    };
  }, [resource, preview, lookupRevision]);
  const lookupRetry = lookupError && (
    <p role="alert">
      {ar ? "تعذّر تحميل الخيارات." : "Could not load choices."}{" "}
      <button type="button" onClick={() => retryLookup((n) => n + 1)}>
        {ar ? "إعادة المحاولة" : "Retry"}
      </button>
    </p>
  );
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const start = (current - 1) * size;
  const status = (row: MasterRecord) =>
    row.is_deleted
      ? ar
        ? "محذوف"
        : "Removed"
      : row.is_active
        ? ar
          ? "نشط"
          : "Active"
        : ar
          ? "غير نشط"
          : "Inactive";
  async function remove(row: MasterRecord) {
    if (!row.id || deleting) return;
    setActionError("");
    setDeleting(true);
    try {
      if (!preview)
        await masterDataApi.remove(resource, row.id, row.row_version);
      setNotice(ar ? "تم حذف الخيار." : "Option removed.");
      if (record) setParams({ view: resource });
      refresh((n) => n + 1);
    } catch (e) {
      const failure = masterError(e);
      if (!failure.status || failure.status >= 500 || failure.status === 409) {
        try {
          const current = await masterDataApi.inspect(resource, row.id);
          if (current.is_deleted) {
            setNotice(ar ? "تم حذف الخيار." : "Option removed.");
            setParams({ view: resource });
            refresh((n) => n + 1);
            return;
          }
          refresh((n) => n + 1);
        } catch {
          /* Keep the original error visible. */
        }
      }
      setActionError(
        failure.safeMessage ||
          (ar ? "تعذّر حذف السجل." : "Unable to remove the record."),
      );
    } finally {
      setRemoving(null);
      setDeleting(false);
    }
  }
  async function openAction(
    row: MasterRecord,
    action: (row: MasterRecord) => void,
  ) {
    try {
      setActionError("");
      const latest = preview
        ? row
        : await masterDataApi.inspect(resource, String(row.id));
      if (latest.is_deleted) {
        refresh((n) => n + 1);
        return;
      }
      action({ ...latest, id: row.id } as MasterRecord);
    } catch (e) {
      setError(
        masterError(e).safeMessage ||
          (ar ? "تعذّر فتح السجل." : "Could not open record."),
      );
    }
  }
  const actions = (row: MasterRecord) =>
    row.is_deleted ? null : (
      <div className="tax-actions">
        <button onClick={() => void openAction(row, setEditor)}>
          <Edit3 size={15} />
          {ar ? "تحرير" : "Edit"}
        </button>
        <button
          className="tax-remove"
          onClick={() => void openAction(row, setRemoving)}
        >
          <Trash2 size={15} />
          {ar ? "حذف" : "Remove"}
        </button>
      </div>
    );
  const recordTitle =
    inspect?.id === record
      ? label(inspect, locale)
      : ar
        ? "التفاصيل"
        : "Details";
  return (
    <>
      <header className="admin-staff-heading tax-heading">
        {record && (
          <div className="tax-path">
            <Link className="tax-back" to={listUrl}>
              <ArrowLeft size={15} />
              {ar ? "رجوع" : "Back"}
            </Link>
            <nav aria-label={ar ? "مسار التنقل" : "Breadcrumb"}>
              <ol>
                <li>
                  <Link to={listUrl}>{title}</Link>
                </li>
                <li>
                  <ChevronRight size={13} />
                  <span aria-current="page">{recordTitle}</span>
                </li>
              </ol>
            </nav>
          </div>
        )}
        <div className="tax-title">
          <h1>{record ? recordTitle : title}</h1>
          {record && inspect?.id === record && actions(inspect)}
        </div>
      </header>
      <section className="admin-staff tax-directory">
        {lookupRetry}
        {actionError && <p role="alert">{actionError}</p>}
        {error && (
          <p role="alert">
            <AlertCircle size={16} /> {error}{" "}
            <button onClick={() => refresh((n) => n + 1)}>
              {ar ? "إعادة المحاولة" : "Retry"}
            </button>
          </p>
        )}
        {notice && (
          <p role="status">
            <Check size={16} /> {notice}
          </p>
        )}
        {record ? (
          busy ? (
            <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
          ) : (
            inspect?.id === record && (
              <Details row={inspect} ar={ar} formats={formats} />
            )
          )
        ) : (
          <>
            <div className="staff-tools">
              <label className="staff-search">
                <Search size={17} />
                <input
                  type="search"
                  aria-label={ar ? "بحث" : "Search"}
                  placeholder={(ar ? "بحث" : "Search") + " · " + title}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              {resource === "banks" && (
                <button
                  className="tax-filter-button"
                  aria-expanded={filtersOpen}
                  aria-controls="bank-filters"
                  onClick={() => setFiltersOpen(!filtersOpen)}
                >
                  <SlidersHorizontal size={16} />
                  {ar ? "عوامل التصفية" : "Filters"}
                </button>
              )}
              <button
                className="admin-create"
                onClick={() => setEditor({ row_version: 0, is_active: true })}
              >
                <Plus size={16} />
                {ar ? "إنشاء" : "Create"}
              </button>
            </div>
            {filtersOpen && (
              <div className="tax-filters" id="bank-filters">
                <Select
                  label={ar ? "الدولة" : "Country"}
                  value={country}
                  onValueChange={(v) => {
                    setCountry(v);
                    setPage(1);
                  }}
                >
                  <option value="">{ar ? "الكل" : "All"}</option>
                  {countries.map((c) => (
                    <option key={String(c.id)} value={String(c.id)}>
                      {label(c, locale)}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {country && (
              <div className="tax-chips">
                <button
                  onClick={() => {
                    setCountry("");
                    setPage(1);
                  }}
                >
                  {label(
                    countries.find((c) => c.id === country) ?? {
                      row_version: 0,
                    },
                    locale,
                  )}{" "}
                  ×
                </button>
              </div>
            )}
            <div className="staff-directory-body">
              <table className="staff-table tax-table">
                <thead>
                  <tr>
                    <th>{ar ? "الاسم بالإنجليزية" : "English name"}</th>
                    <th>{ar ? "الاسم بالعربية" : "Arabic name"}</th>
                    {resource === "banks" && (
                      <th>{ar ? "الدولة" : "Country"}</th>
                    )}
                    {resource === "document-types" && (
                      <th>{ar ? "الصيغ" : "Formats"}</th>
                    )}
                    <th>{ar ? "الحالة" : "Status"}</th>
                    <th>{ar ? "إجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {!busy &&
                    !error &&
                    rows.slice(start, start + size).map((row) => (
                      <tr key={row.id}>
                        <td>
                          <Link
                            to={
                              listUrl +
                              "&record=" +
                              encodeURIComponent(String(row.id))
                            }
                          >
                            <bdi>{String(row.name_en || "—")}</bdi>
                          </Link>
                        </td>
                        <td>
                          <bdi>{String(row.name_ar || "—")}</bdi>
                        </td>
                        {resource === "banks" && (
                          <td>
                            {label((row.country || {}) as MasterRecord, locale)}
                          </td>
                        )}
                        {resource === "document-types" && (
                          <td>
                            <bdi>
                              {formatNames(row.allowed_mime_types, formats, ar)}
                            </bdi>
                          </td>
                        )}
                        <td>{status(row)}</td>
                        <td>{actions(row)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {busy ? (
                <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
              ) : (
                !error &&
                !rows.length && (
                  <p>{ar ? "لا توجد سجلات مطابقة." : "No matching records."}</p>
                )
              )}
            </div>
            <footer className="staff-pagination">
              <div className="staff-page-summary">
                <span>
                  {ar ? "عرض" : "Showing"} {rows.length ? start + 1 : 0}–
                  {Math.min(start + size, rows.length)} {ar ? "من" : "of"}{" "}
                  {rows.length}
                </span>
                <Select
                  label={ar ? "عدد الصفوف لكل صفحة" : "Rows per page"}
                  hideLabel
                  value={String(size)}
                  onValueChange={(v) => {
                    setSize(Number(v));
                    setPage(1);
                  }}
                >
                  {[5, 10, 25, 50].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </Select>
              </div>
              <AdminPagination
                page={current}
                pages={pages}
                onChange={setPage}
              />
            </footer>
          </>
        )}
        {removing && (
          <Dialog
            open
            title={(ar ? "حذف " : "Remove ") + label(removing, locale)}
            onClose={() => {
              if (!deleting) setRemoving(null);
            }}
          >
            <p>{ar ? "هل تريد حذف هذا الخيار؟" : "Remove this option?"}</p>
            <div className="tax-actions">
              <Button
                disabled={deleting}
                variant="secondary"
                onClick={() => setRemoving(null)}
              >
                {ar ? "إلغاء" : "Cancel"}
              </Button>
              <Button disabled={deleting} onClick={() => void remove(removing)}>
                {ar ? "حذف" : "Remove"}
              </Button>
            </div>
          </Dialog>
        )}
        {editor && (
          <Editor
            resource={resource}
            value={editor}
            countries={countries}
            formats={formats}
            lookupRetry={lookupRetry}
            preview={preview}
            onExisting={(key) => {
              setEditor(null);
              setParams({ view: resource, record: key });
            }}
            onClose={() => setEditor(null)}
            onSaved={() => {
              setEditor(null);
              setNotice(ar ? "تم الحفظ." : "Saved.");
              refresh((n) => n + 1);
            }}
          />
        )}
      </section>
    </>
  );
}

function Editor({
  resource,
  value,
  lookupRetry,
  countries,
  formats,
  preview,
  onClose,
  onSaved,
  onExisting,
}: {
  resource: MasterResource;
  value: MasterRecord;
  lookupRetry: React.ReactNode;
  countries: MasterRecord[];
  formats: DocumentFormat[];
  preview: boolean;
  onClose: () => void;
  onSaved: () => void;
  onExisting: (key: string) => void;
}) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const editing = !!value.id;
  const [base, setBase] = useState(value);
  const [form, setForm] = useState<MasterRecord>({
    ...(resource === "identity-document-types"
      ? { applies_to: "any", requires_expiry: true }
      : {}),
    ...value,
  });
  const options = useMemo(() => canonicalChoices(resource), [resource]);
  const [key] = useState(() => crypto.randomUUID() as string);
  const [canonical, setCanonical] = useState("");
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const uncertain = useRef("");
  const [existingKey, setExistingKey] = useState("");
  const [conflict, setConflict] = useState(false);
  const [latestSummary, setLatestSummary] = useState("");

  const set = (key: string, v: unknown) =>
    setForm((old) => ({ ...old, [key]: v }));
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || conflict || lookupRetry) return;
    lock.current = true;
    setPending(true);
    setError("");
    const stable = options.length ? canonical : key;
    const keyField = resource === "languages" ? "iso_code" : "code";
    try {
      if (
        resource === "document-types" &&
        !(form.allowed_mime_types as string[] | undefined)?.length
      )
        throw new Error(
          ar ? "اختر صيغة واحدة على الأقل." : "Choose at least one format.",
        );
      if (resource === "banks" && !form.country_id)
        throw new Error(ar ? "اختر الدولة." : "Select a country.");
      if (!editing && !stable)
        throw new Error(ar ? "اختر نوع السجل." : "Select a catalogue entry.");
      if (preview) {
        onSaved();
        return;
      }
      if (editing) {
        const changes = changedFields(resource, form, base);
        if (Object.keys(changes).length)
          await masterDataApi.update(resource, String(value.id), {
            ...changes,
            row_version: base.row_version,
          });
      } else {
        if (uncertain.current) {
          const entries = await masterDataApi.list(resource, {
            search: uncertain.current,
          });
          const match = entries.find((r) => r[keyField] === uncertain.current);
          if (match) {
            const existing = await masterDataApi.inspect(
              resource,
              String(match.id ?? match.code),
            );
            if (
              Object.entries(writable(resource, form)).every(
                ([k, v]) => JSON.stringify(existing[k]) === JSON.stringify(v),
              )
            ) {
              onSaved();
              return;
            }
            setExistingKey(String(existing.id ?? existing.code));
            throw new Error(
              ar
                ? "السجل موجود. افتحه للتحقق من القيم المحفوظة."
                : "This entry exists. Open its detail to review the saved values.",
            );
          }
          uncertain.current = "";
        }
        try {
          await masterDataApi.create(resource, {
            ...writable(resource, form),
            [keyField]: stable,
          });
        } catch (e) {
          const status = masterError(e).status;
          if (!status || status >= 500) uncertain.current = stable;
          if (status === 409) {
            const matches = await masterDataApi.list(resource, {
              search: stable,
            });
            const match = matches.find((row) => row[keyField] === stable);
            if (match) setExistingKey(String(match.id ?? match.code));
          }
          throw e;
        }
      }
      onSaved();
    } catch (e) {
      const failure = masterError(e);
      if (
        editing &&
        ((!failure.status && failure.code !== "unexpected_error") ||
          failure.status >= 500 ||
          (failure.status === 409 &&
            /changed|version|stale/i.test(failure.safeMessage || "")))
      )
        setConflict(true);
      setError(
        Object.entries(failure.fields)
          .map(([field, msg]) => field + " · " + msg)
          .join(" ") ||
          failure.safeMessage ||
          (e instanceof Error &&
          !failure.status &&
          failure.code === "unexpected_error"
            ? e.message
            : ar
              ? "تعذر حفظ التغييرات."
              : "Unable to save changes."),
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  async function reload() {
    const changes = changedFields(resource, form, base);
    try {
      const latest = (await masterDataApi.inspect(
        resource,
        String(value.id),
      )) as MasterRecord;
      if (latest.is_deleted) {
        onSaved();
        return;
      }
      setBase(latest);
      setForm({ ...latest, ...changes });
      setConflict(false);
      setError("");
      setLatestSummary(
        Object.keys(changes)
          .map((k) => {
            const v = latest[k];
            if (k === "country_id")
              return label((latest.country || {}) as MasterRecord, locale);
            if (k === "allowed_mime_types") return formatNames(v, formats, ar);
            return String(v ?? "—");
          })
          .join(" · "),
      );
    } catch (e) {
      setError(
        masterError(e).safeMessage ||
          (ar ? "تعذّر تحميل السجل." : "Could not reload record."),
      );
    }
  }
  const basic = (
    <div className="tax-pair">
      <label>
        {ar ? "الاسم بالإنجليزية" : "English name"}
        <input
          required
          value={input(form, "name_en")}
          onChange={(e) => set("name_en", e.target.value)}
        />
      </label>
      <label>
        {ar ? "الاسم بالعربية" : "Arabic name"}
        <input
          required
          dir="rtl"
          value={input(form, "name_ar")}
          onChange={(e) => set("name_ar", e.target.value)}
        />
      </label>
    </div>
  );
  return (
    <Dialog
      open
      onClose={() => {
        if (!lock.current) onClose();
      }}
      title={`${editing ? (ar ? "تحرير" : "Edit") : ar ? "إضافة" : "Add"} ${names[resource][ar ? 1 : 0]}`}
    >
      <form className="tax-form" onSubmit={save}>
        {!editing && options.length > 0 && (
          <Select
            searchable
            required
            label={names[resource][Number(ar)]}
            value={canonical}
            onValueChange={(v) => {
              setCanonical(v);
              setExistingKey("");
              const entry = options.find((o) => o.key === v);
              if (entry)
                setForm((old) => ({
                  ...old,
                  name_en: entry.en,
                  name_ar: entry.ar,
                }));
            }}
          >
            <option value="">{ar ? "اختر…" : "Choose…"}</option>
            {options.map((o) => (
              <option key={o.key} value={o.key}>
                {ar ? o.ar : o.en}
              </option>
            ))}
          </Select>
        )}
        {basic}
        {resource === "banks" && (
          <Select
            label={ar ? "الدولة" : "Country"}
            required
            value={input(form, "country_id")}
            onValueChange={(v) => set("country_id", v)}
          >
            <option value="">{ar ? "اختر الدولة" : "Select country"}</option>
            {countries.map((c) => (
              <option key={String(c.id)} value={String(c.id)}>
                {label(c, locale)}
              </option>
            ))}
          </Select>
        )}
        {resource === "identity-document-types" && (
          <>
            <Select
              label={ar ? "ينطبق على" : "Applies to"}
              value={input(form, "applies_to") || "any"}
              onValueChange={(v) => set("applies_to", v)}
            >
              <option value="any">{ar ? "الكل" : "Any"}</option>
              <option value="citizen">{ar ? "مواطن" : "Citizen"}</option>
              <option value="resident">{ar ? "مقيم" : "Resident"}</option>
              <option value="international">
                {ar ? "دولي" : "International"}
              </option>
            </Select>
            <label className="tax-check">
              <input
                type="checkbox"
                checked={Boolean(form.requires_expiry ?? true)}
                onChange={(e) => set("requires_expiry", e.target.checked)}
              />
              {ar ? "يتطلب تاريخ انتهاء" : "Requires expiry"}
            </label>
          </>
        )}
        {resource === "document-types" && (
          <>
            <label>
              {ar ? "الوصف بالإنجليزية" : "English description"}
              <textarea
                value={input(form, "description_en")}
                onChange={(e) => set("description_en", e.target.value)}
              />
            </label>
            <label>
              {ar ? "الوصف بالعربية" : "Arabic description"}
              <textarea
                dir="rtl"
                value={input(form, "description_ar")}
                onChange={(e) => set("description_ar", e.target.value)}
              />
            </label>
            <fieldset>
              <legend>{ar ? "الصيغ المسموحة" : "Allowed formats"}</legend>
              {formats.map((f) => (
                <label className="tax-check" key={f.mime_type}>
                  <input
                    type="checkbox"
                    disabled={
                      form.code === "profile_photo" &&
                      !["image/jpeg", "image/png"].includes(f.mime_type)
                    }
                    checked={(
                      (form.allowed_mime_types as string[]) || []
                    ).includes(f.mime_type)}
                    onChange={(e) =>
                      set(
                        "allowed_mime_types",
                        e.target.checked
                          ? [
                              ...((form.allowed_mime_types as string[]) || []),
                              f.mime_type,
                            ]
                          : (
                              (form.allowed_mime_types as string[]) || []
                            ).filter((m) => m !== f.mime_type),
                      )
                    }
                  />
                  {f.label}
                </label>
              ))}
            </fieldset>
            <label className="tax-check">
              <input
                type="checkbox"
                checked={Boolean(form.requires_expiry)}
                onChange={(e) => set("requires_expiry", e.target.checked)}
              />
              {ar ? "يتطلب تاريخ انتهاء" : "Requires expiry"}
            </label>
          </>
        )}
        {
          <label className="tax-check">
            <input
              type="checkbox"
              checked={Boolean(form.is_active ?? true)}
              onChange={(e) => set("is_active", e.target.checked)}
            />
            {ar ? "نشط" : "Active"}
          </label>
        }
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="tax-actions">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={onClose}
          >
            {ar ? "إلغاء" : "Cancel"}
          </Button>
          {lookupRetry}
          {latestSummary && (
            <p role="status">
              {ar ? "القيم المحفوظة" : "Currently saved"} · {latestSummary}
            </p>
          )}
          {existingKey && (
            <Button type="button" onClick={() => onExisting(existingKey)}>
              {ar ? "عرض السجل" : "View existing record"}
            </Button>
          )}
          {conflict && (
            <Button type="button" onClick={() => void reload()}>
              {ar ? "تحميل أحدث نسخة" : "Reload latest"}
            </Button>
          )}
          <Button
            type="submit"
            disabled={
              pending ||
              conflict ||
              !!lookupRetry ||
              (resource === "document-types" && !formats.length) ||
              (resource === "banks" && !countries.length && !preview)
            }
          >
            {ar ? "حفظ" : "Save"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
function Details({
  row,
  ar,
  formats,
}: {
  row: MasterRecord;
  ar: boolean;
  formats: DocumentFormat[];
}) {
  const fields = [
    ["name_en", "English name", "الاسم بالإنجليزية"],
    ["name_ar", "Arabic name", "الاسم بالعربية"],
    ["description_en", "English description", "الوصف بالإنجليزية"],
    ["description_ar", "Arabic description", "الوصف بالعربية"],
    ["country", "Country", "الدولة"],
    ["minor_unit_digits", "Decimal places", "المنازل العشرية"],
    ["applies_to", "Applies to", "ينطبق على"],
    ["requires_expiry", "Requires expiry date", "يتطلب تاريخ انتهاء"],
    ["allowed_mime_types", "Allowed formats", "الصيغ المسموحة"],
    [
      "max_size_bytes",
      "Maximum file size (bytes)",
      "الحد الأقصى لحجم الملف (بايت)",
    ],
    ["is_active", "Status", "الحالة"],
  ];
  function display(key: string) {
    const v = row[key];
    if (key === "allowed_mime_types") return formatNames(v, formats, ar);
    if (key === "is_active")
      return row.is_deleted
        ? ar
          ? "محذوف"
          : "Removed"
        : v
          ? ar
            ? "نشط"
            : "Active"
          : ar
            ? "غير نشط"
            : "Inactive";
    if (typeof v === "boolean")
      return v ? (ar ? "نعم" : "Yes") : ar ? "لا" : "No";
    if (Array.isArray(v)) return v.join(", ") || "—";
    if (v && typeof v === "object")
      return label(v as MasterRecord, ar ? "ar" : "en");
    return String(v ?? "—");
  }
  return (
    <div className="tax-detail">
      <dl>
        {fields
          .filter(([key]) => key in row)
          .map(([key, en, arabic]) => (
            <div key={key}>
              <dt>{ar ? arabic : en}</dt>
              <dd>
                <bdi>{display(key)}</bdi>
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

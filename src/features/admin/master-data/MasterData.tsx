import { useEffect, useState } from "react";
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
                apiError(e).safeMessage ||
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
    if (resource === "document-types") {
      if (preview) {
        setFormats(previewFormats);
        return;
      }
      let active = true;
      void masterDataApi
        .formats()
        .then((options) => {
          if (active) setFormats(options);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
    if (!preview && resource === "banks")
      void masterDataApi
        .countries()
        .then((r) => setCountries(r.countries as MasterRecord[]))
        .catch(() => {});
  }, [preview, resource]);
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
    setDeleting(true);
    try {
      if (!preview)
        await masterDataApi.remove(resource, row.id, row.row_version);
      setNotice(ar ? "تم حذف الخيار." : "Option removed.");
      if (record) setParams({ view: resource });
      refresh((n) => n + 1);
    } catch (e) {
      setError(
        apiError(e).safeMessage ||
          (ar ? "تعذّر حذف السجل." : "Unable to remove the record."),
      );
    } finally {
      setRemoving(null);
      setDeleting(false);
    }
  }
  const actions = (row: MasterRecord) => (
    <div className="tax-actions">
      <button onClick={() => setEditor(row)}>
        <Edit3 size={15} />
        {ar ? "تحرير" : "Edit"}
      </button>
      <button className="tax-remove" onClick={() => setRemoving(row)}>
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
            preview={preview}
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
  countries,
  formats,
  preview,
  onClose,
  onSaved,
}: {
  resource: MasterResource;
  value: MasterRecord;
  countries: MasterRecord[];
  formats: DocumentFormat[];
  preview: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const editing = !!value.id;
  const [form, setForm] = useState<MasterRecord>({ ...value });
  const set = (key: string, v: unknown) =>
    setForm((old) => ({ ...old, [key]: v }));
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (preview) {
      onSaved();
      return;
    }
    try {
      const body: Record<string, unknown> = { ...form };
      delete body.id;
      delete body.row_version;
      delete body.is_deleted;
      delete body.sort_order;
      delete body.country;
      delete body.max_size_bytes;
      delete body.minor_unit_digits;
      delete body.code;
      delete body.iso_code;
      if (editing) {
        body.row_version = value.row_version;
        await masterDataApi.update(resource, String(value.id), body);
      } else await masterDataApi.create(resource, body);
      onSaved();
    } catch (e) {
      setError(
        apiError(e).safeMessage ||
          (ar ? "تعذر حفظ التغييرات." : "Unable to save changes."),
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
      onClose={onClose}
      title={`${editing ? (ar ? "تحرير" : "Edit") : ar ? "إضافة" : "Add"} ${names[resource][ar ? 1 : 0]}`}
    >
      <form className="tax-form" onSubmit={save}>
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
          <Button type="button" variant="secondary" onClick={onClose}>
            {ar ? "إلغاء" : "Cancel"}
          </Button>
          <Button type="submit">{ar ? "حفظ" : "Save"}</Button>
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

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Edit3, Eye, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiError } from "../../../api/client";
import { guestPreview } from "../../../app/guestPreview";
import { useSession } from "../../../stores/session";
import { usePreferences } from "../../../stores/preferences";
import { Button, Dialog } from "../../../components/ui/primitives";
import { masterDataApi, masterResources, type MasterRecord, type MasterResource } from "./api";
import "./master-data.css";

const names: Record<MasterResource, [string, string]> = {
  languages: ["Languages", "اللغات"],
  "education-levels": ["Education levels", "المستويات التعليمية"],
  "experience-levels": ["Experience levels", "مستويات الخبرة"],
  banks: ["Banks", "البنوك"],
  currencies: ["Currencies", "العملات"],
  "identity-document-types": ["Identity document types", "أنواع وثائق الهوية"],
  "document-types": ["Upload document types", "أنواع مستندات الرفع"],
};
const previewRows: Record<MasterResource, MasterRecord[]> = {
  languages: [{ id: "language-1", row_version: 1, name_en: "Arabic", name_ar: "العربية", iso_code: "ar", is_active: true, is_deleted: false }],
  "education-levels": [{ id: "education-1", row_version: 1, name_en: "Bachelor's degree", name_ar: "درجة البكالوريوس", code: "bachelor", is_active: true, is_deleted: false }],
  "experience-levels": [{ id: "experience-1", row_version: 1, name_en: "Intermediate", name_ar: "متوسط", code: "intermediate", is_active: true, is_deleted: false }],
  banks: [{ id: "bank-1", row_version: 1, name_en: "Example Bank", name_ar: "البنك النموذجي", code: "example-bank", country: { name_en: "Saudi Arabia", name_ar: "المملكة العربية السعودية" }, is_active: true, is_deleted: false }],
  currencies: [{ id: "currency-1", row_version: 1, name_en: "Saudi Riyal", name_ar: "الريال السعودي", code: "SAR", minor_unit_digits: 2, is_active: true, is_deleted: false }],
  "identity-document-types": [{ id: "identity-1", row_version: 1, name_en: "National ID", name_ar: "الهوية الوطنية", code: "national_id", applies_to: "citizen", requires_expiry: false, is_active: true, is_deleted: false }],
  "document-types": [{ id: "document-1", row_version: 1, name_en: "IBAN certificate", name_ar: "شهادة الآيبان", code: "iban_certificate", allowed_mime_types: ["application/pdf"], requires_expiry: false, max_size_bytes: 921600, is_active: true, is_deleted: false }],
};
const label = (row: MasterRecord, locale: string) => String(row[locale === "ar" ? "name_ar" : "name_en"] || row.name_en || "—");
const input = (row: MasterRecord, key: string) => String(row[key] ?? "");

export function MasterData() {
  const auth = useSession();
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const [params] = useSearchParams();
  const raw = params.get("view") as MasterResource | null;
  const resource = masterResources.includes(raw as MasterResource) ? raw as MasterResource : "languages";
  const preview = guestPreview && auth.kind === "anonymous";
  const [rows, setRows] = useState<MasterRecord[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("active");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [country, setCountry] = useState("");
  const [countries, setCountries] = useState<MasterRecord[]>([]);
  const [formats, setFormats] = useState<{ label: string; mime_type: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<MasterRecord | null>(null);
  const [inspect, setInspect] = useState<MasterRecord | null>(null);
  const [notice, setNotice] = useState("");
  const title = names[resource][ar ? 1 : 0];

  async function load() {
    if (preview) { setRows(previewRows[resource]); return; }
    setBusy(true); setError("");
    try {
      const result = await masterDataApi.list(resource, { search: query || undefined, is_active: status === "all" ? undefined : status === "active", include_deleted: includeDeleted, ...(resource === "banks" && country ? { country_id: country } : {}) });
      setRows(result as MasterRecord[]);
    } catch (e) { setError(apiError(e).safeMessage || "Unable to load this list."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [resource, preview, status, includeDeleted, country]);
  useEffect(() => {
    if (preview) { setFormats([{ label: "PDF", mime_type: "application/pdf" }, { label: "JPEG", mime_type: "image/jpeg" }, { label: "PNG", mime_type: "image/png" }]); return; }
    void masterDataApi.countries().then((r) => setCountries(r.countries as MasterRecord[])).catch(() => {});
    void masterDataApi.formats().then(setFormats).catch(() => {});
  }, [preview]);
  const visible = useMemo(() => preview && query ? rows.filter((r) => `${r.name_en} ${r.name_ar} ${r.code || ""}`.toLowerCase().includes(query.toLowerCase())) : rows, [rows, query, preview]);
  async function inspectRow(row: MasterRecord) {
    if (preview || !row.id) { setInspect(row); return; }
    try { setInspect(await masterDataApi.inspect(resource, row.id) as MasterRecord); } catch (e) { setError(apiError(e).safeMessage || "Unable to inspect this record."); }
  }
  async function remove(row: MasterRecord) {
    if (preview || !row.id || !confirm(ar ? "حذف هذا الخيار؟" : "Remove this option?")) return;
    try { await masterDataApi.remove(resource, row.id, row.row_version); setNotice(ar ? "تم حذف الخيار." : "Option removed."); await load(); } catch (e) { setError(apiError(e).safeMessage || "The record changed. Reload it and try again."); }
  }
  return <div className="master-data-screen">
    <header className="master-data-heading"><div><p className="admin-eyebrow">{ar ? "إدارة البيانات الرئيسية" : "Master data management"}</p><h1>{title}</h1><p>{ar ? "إدارة الاختيارات المستخدمة في جميع رحلات مطلوب." : "Manage the shared choices used across Matloob workflows."}</p></div><Button onClick={() => setEditor({ row_version: 0, is_active: true })}><Plus size={16}/>{ar ? "إضافة" : "Add option"}</Button></header>
    <div className="master-data-toolbar"><label className="master-search"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void load()} placeholder={ar ? "بحث بالاسم أو الرمز" : "Search by name or code"}/></label><select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={ar ? "الحالة" : "Status"}><option value="active">{ar ? "نشطة" : "Active"}</option><option value="all">{ar ? "الكل" : "All"}</option><option value="inactive">{ar ? "غير نشطة" : "Inactive"}</option></select>{resource === "banks" && <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label={ar ? "الدولة" : "Country"}><option value="">{ar ? "كل الدول" : "All countries"}</option>{countries.map((c) => <option key={String(c.id)} value={String(c.id)}>{label(c, locale)}</option>)}</select>}<label className="master-check"><input type="checkbox" checked={includeDeleted} onChange={(e) => setIncludeDeleted(e.target.checked)}/>{ar ? "تضمين المحذوفة" : "Include deleted"}</label><Button variant="secondary" onClick={() => void load()}><RotateCcw size={15}/>{ar ? "تحديث" : "Refresh"}</Button></div>
    {error && <div className="master-alert" role="alert"><AlertCircle size={17}/>{error}</div>}{notice && <div className="master-success" role="status"><Check size={17}/>{notice}</div>}
    <div className="master-table-wrap"><table className="master-table"><thead><tr><th>{ar ? "الاسم" : "Name"}</th><th>{ar ? "الرمز" : "Code"}</th>{resource === "banks" && <th>{ar ? "الدولة" : "Country"}</th>}{resource === "document-types" && <th>{ar ? "الصيغ" : "Formats"}</th>}<th>{ar ? "الحالة" : "Status"}</th><th><span className="sr-only">{ar ? "إجراءات" : "Actions"}</span></th></tr></thead><tbody>{busy ? <tr><td colSpan={6}>{ar ? "جارٍ التحميل…" : "Loading…"}</td></tr> : visible.length === 0 ? <tr><td colSpan={6}>{ar ? "لا توجد نتائج" : "No records found"}</td></tr> : visible.map((row) => <tr key={String(row.id)}><td><strong>{label(row, locale)}</strong><small>{String(locale === "ar" ? row.name_en || "" : row.name_ar || "")}</small></td><td>{String(row.iso_code || row.code || "—")}</td>{resource === "banks" && <td>{label((row.country || {}) as MasterRecord, locale)}</td>}{resource === "document-types" && <td>{(row.allowed_mime_types as string[] || []).map((m) => m.split("/").pop()).join(", ")}</td>}<td><span className={`master-status ${row.is_active ? "is-active" : "is-inactive"}`}>{row.is_deleted ? (ar ? "محذوفة" : "Deleted") : row.is_active ? (ar ? "نشطة" : "Active") : (ar ? "غير نشطة" : "Inactive")}</span></td><td className="master-actions"><button onClick={() => void inspectRow(row)} aria-label={`${ar ? "عرض" : "Inspect"} ${label(row, locale)}`}><Eye size={16}/></button><button onClick={() => setEditor(row)} aria-label={`${ar ? "تحرير" : "Edit"} ${label(row, locale)}`}><Edit3 size={16}/></button><button onClick={() => void remove(row)} aria-label={`${ar ? "حذف" : "Remove"} ${label(row, locale)}`}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div>
    {editor && <Editor resource={resource} value={editor} countries={countries} formats={formats} preview={preview} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setNotice(ar ? "تم الحفظ." : "Saved."); void load(); }}/>} {inspect && <Details row={inspect} onClose={() => setInspect(null)}/>} 
  </div>;
}

function Editor({ resource, value, countries, formats, preview, onClose, onSaved }: { resource: MasterResource; value: MasterRecord; countries: MasterRecord[]; formats: { label: string; mime_type: string }[]; preview: boolean; onClose: () => void; onSaved: () => void }) {
  const { locale } = usePreferences(); const ar = locale === "ar"; const editing = !!value.id; const [form, setForm] = useState<MasterRecord>({ ...value }); const set = (key: string, v: unknown) => setForm((old) => ({ ...old, [key]: v })); const [error, setError] = useState("");
  async function save(e: React.FormEvent) { e.preventDefault(); if (preview) { onSaved(); return; } try { const body: Record<string, unknown> = { ...form }; delete body.id; delete body.row_version; delete body.is_deleted; delete body.sort_order; delete body.country; delete body.max_size_bytes; if (editing) { body.row_version = value.row_version; await masterDataApi.update(resource, String(value.id), body); } else await masterDataApi.create(resource, body); onSaved(); } catch (e) { setError(apiError(e).safeMessage || (ar ? "تعذر حفظ التغييرات." : "Unable to save changes.")); } }
  const basic = <><label>English name<input required value={input(form, "name_en")} onChange={(e) => set("name_en", e.target.value)}/></label><label>Arabic name<input required dir="rtl" value={input(form, "name_ar")} onChange={(e) => set("name_ar", e.target.value)}/></label></>;
  return <Dialog open onClose={onClose} title={`${editing ? (ar ? "تحرير" : "Edit") : (ar ? "إضافة" : "Add")} ${names[resource][ar ? 1 : 0]}`}><form className="master-editor" onSubmit={save}>{basic}{resource !== "languages" && <label>Code<input required disabled={editing || resource === "identity-document-types"} value={input(form, "code")} onChange={(e) => set("code", e.target.value)}/></label>}{resource === "languages" && <label>ISO code<input required disabled={editing} pattern="[a-z]{2,3}" value={input(form, "iso_code")} onChange={(e) => set("iso_code", e.target.value)}/></label>}{resource === "banks" && <label>Country<select required value={input(form, "country_id")} onChange={(e) => set("country_id", e.target.value)}><option value="">Select country</option>{countries.map((c) => <option key={String(c.id)} value={String(c.id)}>{label(c, locale)}</option>)}</select></label>}{resource === "identity-document-types" && <><label>Applies to<select value={input(form, "applies_to") || "any"} onChange={(e) => set("applies_to", e.target.value)}><option value="any">Any</option><option value="citizen">Citizen</option><option value="resident">Resident</option><option value="international">International</option></select></label><label className="master-check"><input type="checkbox" checked={Boolean(form.requires_expiry ?? true)} onChange={(e) => set("requires_expiry", e.target.checked)}/>Requires expiry</label></>}{resource === "document-types" && <><label>English description<textarea value={input(form, "description_en")} onChange={(e) => set("description_en", e.target.value)}/></label><label>Arabic description<textarea dir="rtl" value={input(form, "description_ar")} onChange={(e) => set("description_ar", e.target.value)}/></label><fieldset><legend>Allowed formats</legend>{formats.map((f) => <label className="master-check" key={f.mime_type}><input type="checkbox" checked={(form.allowed_mime_types as string[] || []).includes(f.mime_type)} onChange={(e) => set("allowed_mime_types", e.target.checked ? [...(form.allowed_mime_types as string[] || []), f.mime_type] : (form.allowed_mime_types as string[] || []).filter((m) => m !== f.mime_type))}/>{f.label}</label>)}</fieldset><label className="master-check"><input type="checkbox" checked={Boolean(form.requires_expiry)} onChange={(e) => set("requires_expiry", e.target.checked)}/>Requires expiry</label></>}{<label className="master-check"><input type="checkbox" checked={Boolean(form.is_active ?? true)} onChange={(e) => set("is_active", e.target.checked)}/>Active</label>}{error && <p className="master-alert" role="alert">{error}</p>}<div className="master-editor-actions"><Button type="button" variant="secondary" onClick={onClose}>{ar ? "إلغاء" : "Cancel"}</Button><Button type="submit">{ar ? "حفظ" : "Save"}</Button></div></form></Dialog>;
}
function Details({ row, onClose }: { row: MasterRecord; onClose: () => void }) { const { locale } = usePreferences(); const ar = locale === "ar"; return <Dialog open onClose={onClose} title={label(row, locale)}><div className="master-details">{Object.entries(row).filter(([key]) => !["id", "row_version", "sort_order", "is_deleted"].includes(key)).map(([key, value]) => <div key={key}><span>{key.replaceAll("_", " ")}</span><strong>{Array.isArray(value) ? value.join(", ") : typeof value === "object" ? label((value || {}) as MasterRecord, locale) : String(value ?? "—")}</strong></div>)}<Button onClick={onClose}>{ar ? "إغلاق" : "Close"}</Button></div></Dialog>; }

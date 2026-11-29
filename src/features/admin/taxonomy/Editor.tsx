import { useState, type FormEvent } from "react";
import { Dialog } from "../../../components/ui/primitives";
import { Select } from "../../../components/ui/Select";
import { apiError } from "../../../api/client";
import {
  collections,
  field,
  guidance,
  hierarchy,
  label,
  referenceFields,
  type Collection,
  type Fields,
  type Row,
  type Store,
  type related,
} from "./catalogue";

export type Choices = Partial<Record<Collection, Row[]>>;
export type Operation = { id?: string; remove?: boolean };
type Props = {
  c: Collection;
  role?: string;
  record?: Row;
  operation: Operation;
  store: Store;
  ar: boolean;
  choices: Choices;
  close(): void;
  saved(): void;
  reload(): Promise<unknown>;
};
export function Editor({
  c,
  role,
  record,
  operation,
  store,
  ar,
  choices,
  close,
  saved,
  reload,
}: Props) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [draft, setDraft] = useState<Fields>(() => ({
    is_active: true,
    is_core: false,
    locale: "",
    ...record,
  }));
  const [category, setCategory] = useState(
    () =>
      field(
        choices.subcategories?.find((r) => r.id === draft.subcategory_id),
        "category_id",
      ) || field(draft, "category_id"),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: string, value: Fields[string]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));
  const descriptions = Object.entries(guidance).filter(
    ([key]) =>
      c === "roles" ||
      (key === "description" && hierarchy.some((k) => k === c)),
  );
  const fields = role
    ? c === "aliases"
      ? ["locale", "alias_term"]
      : [
          referenceFields[c as (typeof related)[number]],
          ...(c === "skills" ? ["is_core"] : []),
        ]
    : [
        "name_en",
        "name_ar",
        "is_active",
        ...descriptions.flatMap(([key]) => [key + "_en", key + "_ar"]),
        ...(c === "roles"
          ? ["subcategory_id", "profile_code"]
          : c === "subcategories"
            ? ["category_id"]
            : []),
      ];
  function textInput(
    key: string,
    title: string,
    required = false,
    long = false,
  ) {
    const props = {
      value: field(draft, key),
      required,
      maxLength: long ? 4000 : 255,
      dir: key.endsWith("_ar") ? ("rtl" as const) : ("auto" as const),
      onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    };
    return (
      <label key={key}>
        {title}
        {long ? <textarea {...props} /> : <input {...props} />}
        {errors[key] && <small role="alert">{errors[key]}</small>}
      </label>
    );
  }
  function pick(key: keyof typeof referenceFields) {
    const f = referenceFields[key];
    const rows = (choices[key] ?? []).filter(
      (r) => key !== "subcategories" || r.category_id === category,
    );
    return (
      <Select
        label={collections[key][Number(ar)]}
        required
        value={field(draft, f)}
        error={errors[f]}
        onValueChange={(v) => set(f, v)}
      >
        <option value="">{t("Choose…", "اختر…")}</option>
        {rows.map((r) => (
          <option key={r.id} value={r.id}>
            {label(r, ar)}
          </option>
        ))}
      </Select>
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || conflict) return;
    setBusy(true);
    setError("");
    setErrors({});
    try {
      if (operation.remove && record) await store.remove(c, record, role);
      else {
        const data: Fields = {};
        const invalid: Record<string, string> = {};
        for (const key of fields) {
          const raw = draft[key];
          const v =
            typeof raw === "string" ? raw.trim() || null : (raw ?? null);
          const required =
            key.endsWith("_id") ||
            [
              "name_en",
              "name_ar",
              "alias_term",
              "profile_code",
              "locale",
            ].includes(key);
          if (required && !v) invalid[key] = t("Required", "مطلوب");
          if (!record || v !== (record[key] ?? null)) data[key] = v;
        }
        if (Object.keys(invalid).length) {
          setErrors(invalid);
          return;
        }
        if (record) data.row_version = record.row_version;
        await store.save(c, data, record?.id, role);
      }
      saved();
    } catch (err) {
      const p = apiError(err);
      setErrors(p.fields);
      setConflict(p.status === 409 && !!record);
      setError(
        p.status === 409
          ? t(
              "A value already exists or this record has changed. Check the values and reload the latest record before retrying.",
              "القيمة موجودة أو تم تعديل السجل. تحقق من القيم وأعد تحميل السجل.",
            )
          : p.status === 403
            ? t(
                "You no longer have permission to make this change.",
                "لم تعد لديك صلاحية التعديل.",
              )
            : p.safeMessage ||
              t(
                "Could not save the change. Please try again.",
                "تعذّر حفظ التغيير. حاول مجدداً.",
              ),
      );
    } finally {
      setBusy(false);
    }
  }
  const action = operation.remove
    ? t("Remove", "إزالة")
    : record
      ? t("Edit", "تعديل")
      : t("Add", "إضافة");
  const nouns = {
    categories: ["category", "فئة"],
    subcategories: ["subcategory", "فئة فرعية"],
    roles: ["role", "دور مهني"],
    aliases: ["alternative name", "اسم بديل"],
    skills: ["skill", "مهارة"],
    tags: ["tag", "وسم"],
    "event-types": ["event type", "نوع فعالية"],
    "engagement-types": ["engagement type", "نوع تعاقد"],
    industries: ["industry", "قطاع"],
    credentials: ["credential", "مؤهل"],
  };
  const title =
    operation.remove && record
      ? label(record, ar) ||
        field(record, "alias_term") ||
        label(record, ar, "related_name")
      : nouns[c][Number(ar)];
  return (
    <Dialog
      open
      title={action + " " + title}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="tax-form"
        data-role-editor={c === "roles" && !operation.remove}
        onSubmit={submit}
      >
        {operation.remove ? (
          <p>
            {t(
              "Remove this entry? Existing records keep their references.",
              "هل تريد إزالة هذا العنصر؟ ستحتفظ السجلات الحالية بمراجعها.",
            )}
          </p>
        ) : (
          <>
            {!role && (
              <>
                {c === "subcategories" && pick("categories")}
                {c === "roles" && (
                  <>
                    <Select
                      label={collections.categories[Number(ar)]}
                      value={category}
                      onValueChange={(v) => {
                        setCategory(v);
                        set("subcategory_id", "");
                      }}
                    >
                      <option value="">{t("Choose…", "اختر…")}</option>
                      {choices.categories?.map((r) => (
                        <option key={r.id} value={r.id}>
                          {label(r, ar)}
                        </option>
                      ))}
                    </Select>
                    {pick("subcategories")}
                    {textInput(
                      "profile_code",
                      t("Profile code", "رمز الملف المهني"),
                      true,
                    )}
                  </>
                )}
                <div className="tax-pair">
                  {textInput(
                    "name_en",
                    t("English name", "الاسم بالإنجليزية"),
                    true,
                  )}
                  {textInput(
                    "name_ar",
                    t("Arabic name", "الاسم بالعربية"),
                    true,
                  )}
                </div>
                {descriptions.map(([key, names]) => (
                  <div className="tax-pair" key={key}>
                    {textInput(
                      key + "_en",
                      names[Number(ar)] + t(" · English", " · الإنجليزية"),
                      false,
                      true,
                    )}
                    {textInput(
                      key + "_ar",
                      names[Number(ar)] + t(" · Arabic", " · العربية"),
                      false,
                      true,
                    )}
                  </div>
                ))}
                <label className="tax-check">
                  <input
                    type="checkbox"
                    checked={!!draft.is_active}
                    onChange={(e) => set("is_active", e.target.checked)}
                  />
                  {t("Active", "نشط")}
                </label>
                {c === "categories" && !draft.is_active && (
                  <p>
                    {t(
                      "This branch will be hidden from new selections. Each child retains its availability setting.",
                      "سيُخفى هذا الفرع من الخيارات الجديدة مع الاحتفاظ بحالة كل عنصر.",
                    )}
                  </p>
                )}
              </>
            )}
            {role &&
              (c === "aliases" ? (
                <>
                  <Select
                    label={t("Language", "اللغة")}
                    required
                    error={errors.locale}
                    value={field(draft, "locale")}
                    onValueChange={(v) => set("locale", v)}
                  >
                    <option value="">{t("Choose…", "اختر…")}</option>
                    <option value="en">English</option>
                    <option value="ar">العربية</option>
                  </Select>
                  {textInput(
                    "alias_term",
                    t("Alternative name", "الاسم البديل"),
                    true,
                  )}
                </>
              ) : (
                <>
                  {pick(c as (typeof related)[number])}
                  {c === "skills" && (
                    <label className="tax-check">
                      <input
                        type="checkbox"
                        checked={!!draft.is_core}
                        onChange={(e) => set("is_core", e.target.checked)}
                      />
                      {t("Core skill", "مهارة أساسية")}
                    </label>
                  )}
                </>
              ))}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="tax-actions">
          <button type="button" onClick={close} disabled={busy}>
            {t("Cancel", "إلغاء")}
          </button>
          {conflict ? (
            <button type="button" onClick={() => void reload()}>
              {t("Reload latest", "تحميل أحدث نسخة")}
            </button>
          ) : (
            <button className="admin-create" disabled={busy}>
              {operation.remove ? action : t("Save", "حفظ")}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

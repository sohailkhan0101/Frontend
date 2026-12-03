import { useRef, useState, type FormEvent } from "react";
import { RoleLinkFields } from "./RoleLinks";
import {
  linkBaseline,
  saveLinks,
  validLinks,
  type Links,
} from "./roleAssociations";
import { Dialog } from "../../../components/ui/primitives";
import { Select } from "../../../components/ui/Select";
import { apiError } from "../../../api/client";
import {
  collections,
  createFields,
  recoverCreation,
  field,
  guidance,
  hierarchy,
  label,
  referenceFields,
  type Collection,
  type Fields,
  type Row,
  type Store,
} from "./catalogue";

export type Choices = Partial<Record<Collection, Row[]>>;
export type Operation = { id?: string; remove?: boolean };
type Props = {
  c: Collection;
  initialLinks?: Links;
  branch: { category_id: string; subcategory_id: string };
  refreshChoices(): void;
  record?: Row;
  operation: Operation;
  store: Store;
  ar: boolean;
  choices: Choices;
  close(): void;
  saved(): void;
  reload(id?: string): Promise<unknown>;
};
export function Editor({
  c,
  initialLinks = {},
  branch,
  refreshChoices,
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
  const [links, setLinks] = useState<Links>(initialLinks);
  const [savedLinks] = useState(() => linkBaseline(initialLinks));
  const [savedRecord, setSavedRecord] = useState(record);
  const createIntent = useRef<Fields | undefined>(undefined);
  const uncertainCreate = useRef(false);
  const [partial, setPartial] = useState(false);
  const [draft, setDraft] = useState<Fields>(() => ({
    is_active: true,
    ...(!record && (c === "roles" || c === "subcategories")
      ? {
          category_id: choices.categories?.some(
            (r) => r.id === branch.category_id && r.is_active,
          )
            ? branch.category_id
            : "",
          subcategory_id: choices.subcategories?.some(
            (r) =>
              r.id === branch.subcategory_id &&
              r.is_active &&
              choices.categories?.some(
                (parent) => parent.id === r.category_id && parent.is_active,
              ),
          )
            ? branch.subcategory_id
            : "",
        }
      : {}),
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
  const fields = [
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
      (r) =>
        (key !== "subcategories" || r.category_id === category) &&
        ((r.is_active &&
          (key !== "subcategories" ||
            choices.categories?.some(
              (parent) => parent.id === category && parent.is_active,
            ))) ||
          r.id === draft[f]),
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
          <option
            key={r.id}
            value={r.id}
            disabled={
              !r.is_active ||
              (key === "subcategories" &&
                !choices.categories?.some(
                  (parent) => parent.id === category && parent.is_active,
                ))
            }
          >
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
    let current = savedRecord;
    try {
      if (operation.remove && record) await store.remove(c, record);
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
          if (!savedRecord || v !== (savedRecord[key] ?? null)) data[key] = v;
        }
        if (Object.keys(invalid).length) {
          setErrors(invalid);
          return;
        }
        if (c === "roles" && !validLinks(links)) {
          setError(
            t(
              "Complete each linked value and remove duplicates before saving.",
              "أكمل القيم المرتبطة وأزل التكرار قبل الحفظ.",
            ),
          );
          return;
        }
        if (!current && uncertainCreate.current && createIntent.current) {
          const recovered = await recoverCreation(
            store,
            c,
            createIntent.current,
          );
          if (recovered) {
            setSavedRecord(recovered);
            setError(
              t(
                "The previous save succeeded. Review your entries and save to finish.",
                "تم الحفظ السابق. راجع المدخلات ثم احفظ لإكمال العملية.",
              ),
            );
            uncertainCreate.current = false;
            return;
          }
        }
        if (!current || Object.keys(data).length) {
          if (current) data.row_version = current.row_version;
          if (!current) {
            const intent = createIntent.current;
            createIntent.current = createFields(c, {
              ...data,
              ...(intent?.slug ? { slug: intent.slug } : {}),
              ...(intent?.code ? { code: intent.code } : {}),
            });
          }
          try {
            current = await store.save(
              c,
              current ? data : createIntent.current!,
              current?.id,
            );
          } catch (error) {
            const { status } = apiError(error);
            if (!current && (!status || status >= 500))
              uncertainCreate.current = true;
            throw error;
          }
          setSavedRecord(current);
        }
        if (c === "roles") {
          try {
            await saveLinks(store, current.id, links, savedLinks);
          } catch (error) {
            setPartial(true);
            throw error;
          }
        }
      }
      saved();
    } catch (err) {
      const p = apiError(err);
      setErrors(p.fields);
      if ([400, 403, 404].includes(p.status)) refreshChoices();
      const duplicate =
        p.code === "duplicate" || /already exists/i.test(p.safeMessage || "");
      setConflict(
        !!current && (p.status === 404 || (p.status === 409 && !duplicate)),
      );
      setError(
        duplicate
          ? t(
              "This value already exists. Choose a different value.",
              "هذه القيمة موجودة بالفعل. اختر قيمة أخرى.",
            )
          : p.status === 409
            ? t(
                "This record has changed. Reload the latest version and review it before saving.",
                "تم تعديل السجل. أعد تحميل أحدث نسخة وراجعها قبل الحفظ.",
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
          <fieldset className="tax-form-body" disabled={busy}>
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
                  {choices.categories
                    ?.filter((r) => r.is_active || r.id === category)
                    .map((r) => (
                      <option key={r.id} value={r.id} disabled={!r.is_active}>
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
              {textInput("name_ar", t("Arabic name", "الاسم بالعربية"), true)}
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
            {c === "roles" && (
              <RoleLinkFields
                links={links}
                choices={choices}
                ar={ar}
                change={setLinks}
              />
            )}
          </fieldset>
        )}
        {partial && (
          <p role="status">
            {t(
              "The role exists. Some linked changes are still pending.",
              "الدور موجود. بعض التغييرات المرتبطة لم تُحفظ بعد.",
            )}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="tax-actions">
          <button type="button" onClick={close} disabled={busy}>
            {t("Cancel", "إلغاء")}
          </button>
          {conflict ? (
            <button type="button" onClick={() => void reload(savedRecord?.id)}>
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

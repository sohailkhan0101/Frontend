export const collections = {
  categories: ["Categories", "الفئات"],
  subcategories: ["Subcategories", "الفئات الفرعية"],
  roles: ["Occupational roles", "الأدوار المهنية"],
  skills: ["Skills", "المهارات"],
  tags: ["Tags", "الوسوم"],
  "event-types": ["Event types", "أنواع الفعاليات"],
  "engagement-types": ["Engagement types", "أنواع التعاقد"],
  industries: ["Industries", "القطاعات"],
  credentials: ["Credentials", "المؤهلات"],
  aliases: ["Alternative names", "الأسماء البديلة"],
} as const;
export type Collection = keyof typeof collections;
export const hierarchy = ["categories", "subcategories", "roles"] as const;
export const related = [
  "skills",
  "tags",
  "event-types",
  "engagement-types",
] as const;
export const shared = [...related, "industries", "credentials"] as const;
export const referenceFields = {
  categories: "category_id",
  subcategories: "subcategory_id",
  skills: "skill_id",
  tags: "tag_id",
  "event-types": "event_type_id",
  "engagement-types": "engagement_type_id",
} as const;
export const guidance = {
  description: ["Description", "الوصف"],
  credential_check: ["Credential guidance", "إرشادات المؤهلات"],
  typical_shift: ["Typical shift", "الوردية المعتادة"],
  portfolio_note: ["Portfolio expectations", "متطلبات ملف الأعمال"],
  equipment_note: ["Equipment", "المعدات"],
  physical_demands: ["Physical demands", "المتطلبات البدنية"],
} as const;
export type Fields = Record<string, string | number | boolean | null>;
export type Row = Fields & { id: string };
export type Params = Record<string, string | number | boolean>;
export type Listing = { rows: Row[]; total: number; pages: number };
export type Detail = { record: Row; links: Partial<Record<Collection, Row[]>> };
export type Store = {
  list(c: Collection, params: Params, role?: string): Promise<Listing>;
  one(c: Collection, id: string, role?: string): Promise<Row>;
  detail(id: string): Promise<Detail>;
  save(c: Collection, data: Fields, id?: string, role?: string): Promise<Row>;
  remove(c: Collection, row: Row, role?: string): Promise<void>;
};
export function field(row: Fields | undefined, key: string) {
  return String(row?.[key] ?? "");
}
export function label(row: Fields | undefined, ar: boolean, prefix = "name") {
  return (
    field(row, prefix + (ar ? "_ar" : "_en")) ||
    field(row, prefix + "_en") ||
    field(row, prefix + "_ar")
  );
}
export function detailLabel(
  row: Fields | undefined,
  ar: boolean,
  prefix = "name",
) {
  return field(row, prefix + (ar ? "_ar" : "_en"));
}
// The create contracts require private identifiers. Send them only once, and keep them stable on rename.
export function createFields(c: Collection, fields: Fields): Fields {
  const data = { ...fields };
  if (
    (c === "roles" || data.code) &&
    (!hierarchy.some((key) => key === c) || data.slug)
  )
    return data;
  const suffix = crypto.randomUUID();
  if (c !== "roles") data.code ??= suffix;
  if (hierarchy.some((key) => key === c)) {
    const stem = field(fields, "name_en")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 180);
    data.slug ??= [stem, suffix].filter(Boolean).join("-");
  }
  return data;
}

/** Recover only the exact intended creation, even when several names match. */
export async function recoverCreation(
  store: Store,
  c: Collection,
  intent: Fields,
) {
  const key = c === "roles" ? "slug" : "code";
  const search = field(intent, c === "roles" ? "profile_code" : "name_en");
  for (const active of [true, false]) {
    let page = 1;
    while (true) {
      const result = await store.list(c, {
        search,
        is_active: active,
        ...(c === "roles" ? { page, page_size: 50 } : {}),
      });
      const match = result.rows.find((row) => row[key] === intent[key]);
      if (match) return store.one(c, match.id);
      if (page >= result.pages) break;
      page++;
    }
  }
}

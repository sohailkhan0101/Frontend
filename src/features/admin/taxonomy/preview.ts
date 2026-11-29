import { ApiError } from "../../../api/client";
import {
  field,
  related,
  referenceFields,
  type Collection,
  type Row,
  type Store,
} from "./catalogue";

export function previewCatalogue(): Store {
  const tables = new Map<string, Row[]>();
  function table(c: Collection, role?: string) {
    const key = role ? role + "/" + c : c;
    if (!tables.has(key)) tables.set(key, []);
    return tables.get(key)!;
  }
  function seed(c: Collection, name_en: string, name_ar: string, extra = {}) {
    const row = {
      id: `preview-${c}-${table(c).length + 1}`,
      name_en,
      name_ar,
      is_active: true,
      row_version: 1,
      ...extra,
    };
    table(c).push(row);
    return row.id;
  }
  const category = seed("categories", "Event production", "إنتاج الفعاليات", {
    description_en: "Technical production and stage management.",
    description_ar: "الإنتاج التقني وإدارة المسرح.",
  });
  const sub = seed("subcategories", "Technical production", "الإنتاج التقني", {
    category_id: category,
  });
  const role = seed("roles", "AV Technician", "فني الصوت والصورة", {
    subcategory_id: sub,
    profile_code: "P001",
  });
  const skill = seed("skills", "Audio troubleshooting", "تشخيص أعطال الصوت");
  seed("tags", "Backstage", "خلف الكواليس");
  seed("event-types", "Conference", "مؤتمر");
  seed("engagement-types", "Per shift", "لكل وردية");
  seed("industries", "Entertainment", "الترفيه");
  seed("credentials", "First aid", "الإسعافات الأولية");
  table("skills", role).push({
    id: crypto.randomUUID(),
    skill_id: skill,
    is_core: true,
    row_version: 1,
  });
  table("aliases", role).push({
    id: crypto.randomUUID(),
    locale: "en",
    alias_term: "Audio Visual Technician",
    row_version: 1,
  });
  const stage = seed("subcategories", "Stage management", "إدارة المسرح", {
    category_id: category,
  });
  const services = seed("categories", "Guest services", "خدمات الضيوف", {
    description_en: "Guest reception, admissions and ticketing.",
    description_ar: "استقبال الضيوف والدخول والتذاكر.",
  });
  const reception = seed("subcategories", "Guest reception", "استقبال الضيوف", {
    category_id: services,
  });
  const tickets = seed("subcategories", "Ticketing", "التذاكر", {
    category_id: services,
  });
  const operations = seed(
    "categories",
    "Event operations",
    "عمليات الفعاليات",
    {
      description_en: "Site logistics and venue coordination.",
      description_ar: "لوجستيات الموقع وتنسيق أماكن الفعاليات.",
    },
  );
  const logistics = seed("subcategories", "Site logistics", "لوجستيات الموقع", {
    category_id: operations,
  });
  const venues = seed("subcategories", "Venue coordination", "تنسيق المواقع", {
    category_id: operations,
  });
  const roles = [
    [sub, "Lighting Technician", "فني إضاءة"],
    [stage, "Stage Manager", "مدير المسرح"],
    [stage, "Stage Assistant", "مساعد المسرح"],
    [reception, "Guest Host", "مضيف الضيوف"],
    [reception, "VIP Liaison", "منسق كبار الشخصيات"],
    [tickets, "Ticketing Agent", "موظف تذاكر"],
    [tickets, "Admissions Supervisor", "مشرف الدخول"],
    [logistics, "Fleet Coordinator", "منسق الأسطول"],
    [logistics, "Equipment Coordinator", "منسق المعدات"],
    [venues, "Venue Supervisor", "مشرف الموقع"],
    [venues, "Floor Coordinator", "منسق القاعة"],
  ];
  roles.forEach(([subcategory_id, en, ar], i) =>
    seed("roles", en, ar, {
      subcategory_id,
      profile_code: "P" + String(i + 2).padStart(3, "0"),
    }),
  );
  const terms: [Collection, string, string][] = [
    ["skills", "Signal routing", "توجيه الإشارات"],
    ["skills", "Stage coordination", "تنسيق المسرح"],
    ["tags", "Technical crew", "الطاقم التقني"],
    ["tags", "Guest-facing", "التعامل مع الضيوف"],
    ["event-types", "Concert", "حفلة موسيقية"],
    ["event-types", "Exhibition", "معرض"],
    ["engagement-types", "Project contract", "عقد مشروع"],
    ["engagement-types", "Seasonal", "موسمي"],
    ["industries", "Hospitality", "الضيافة"],
    ["industries", "Sports", "الرياضة"],
    ["credentials", "Electrical safety", "السلامة الكهربائية"],
    ["credentials", "Crowd management", "إدارة الحشود"],
  ];
  for (const [c, en, ar] of terms) seed(c, en, ar);
  for (const c of related) {
    const key = referenceFields[c];
    for (const term of table(c).slice(c === "skills" ? 1 : 0, 2))
      table(c, role).push({
        id: crypto.randomUUID(),
        [key]: term.id,
        row_version: 1,
        ...(c === "skills" ? { is_core: false } : {}),
      });
  }
  table("aliases", role).push({
    id: crypto.randomUUID(),
    locale: "ar",
    alias_term: "فني سمعيات ومرئيات",
    row_version: 1,
  });
  Object.assign(table("roles")[0], {
    description_en: "Sets up and monitors sound and video for live events.",
    description_ar: "يجهز أنظمة الصوت والصورة ويراقبها أثناء الفعاليات.",
    typical_shift_en: "Setup, sound check and live show coverage.",
    typical_shift_ar: "تجهيز المعدات وفحص الصوت وتغطية العرض المباشر.",
    equipment_note_en: "Mixing consoles, microphones and video switchers.",
    equipment_note_ar: "وحدات مزج الصوت والميكروفونات وأجهزة تبديل الفيديو.",
  });
  function find(c: Collection, id: string, parent?: string) {
    const row = table(c, parent).find((item) => item.id === id);
    if (!row) throw new ApiError("missing", 404);
    return row;
  }
  function decorate(c: Collection, row: Row, parent?: string): Row {
    if (parent && related.some((key) => key === c)) {
      const term = find(
        c,
        field(row, referenceFields[c as (typeof related)[number]]),
      );
      return {
        ...row,
        related_name_en: term.name_en,
        related_name_ar: term.name_ar,
      };
    }
    if (c !== "roles") return { ...row };
    const s = find("subcategories", field(row, "subcategory_id"));
    const cat = find("categories", field(s, "category_id"));
    return {
      ...row,
      subcategory_name_en: s.name_en,
      subcategory_name_ar: s.name_ar,
      category_name_en: cat.name_en,
      category_name_ar: cat.name_ar,
    };
  }
  return {
    async list(c, params, parent) {
      const rows = table(c, parent)
        .filter((row) => {
          if (row.is_deleted && !params.include_deleted) return false;
          if (parent) return true;
          if (row.is_active !== (params.is_active ?? true)) return false;
          const sub =
            c === "roles"
              ? find("subcategories", field(row, "subcategory_id"))
              : undefined;
          const catId = sub?.category_id ?? row.category_id;
          if (params.is_active !== false && catId) {
            const cat = find("categories", String(catId));
            if (
              !cat.is_active ||
              cat.is_deleted ||
              (sub && (!sub.is_active || sub.is_deleted))
            )
              return false;
          }
          if (
            (params.category_id && catId !== params.category_id) ||
            (params.subcategory_id &&
              row.subcategory_id !== params.subcategory_id)
          )
            return false;
          if (
            c === "roles" &&
            related.some(
              (key) =>
                params[referenceFields[key]] &&
                !table(key, row.id).some(
                  (link) =>
                    !link.is_deleted &&
                    link[referenceFields[key]] === params[referenceFields[key]],
                ),
            )
          )
            return false;
          const names = [row.name_en, row.name_ar, row.profile_code];
          if (c === "roles")
            names.push(
              ...table("aliases", row.id)
                .filter((link) => !link.is_deleted)
                .map((link) => link.alias_term),
            );
          return names
            .join(" ")
            .toLowerCase()
            .includes(String(params.search ?? "").toLowerCase());
        })
        .map((row) => decorate(c, row, parent));
      const size = Number(params.page_size) || rows.length || 1;
      const start = (Number(params.page || 1) - 1) * size;
      return {
        rows: rows.slice(start, start + size),
        total: rows.length,
        pages: Math.ceil(rows.length / size),
      };
    },
    async one(c, id, parent) {
      return decorate(c, find(c, id, parent), parent);
    },
    async detail(id) {
      return {
        record: decorate("roles", find("roles", id)),
        links: Object.fromEntries(
          [...related, "aliases" as const].map((c) => [
            c,
            table(c, id)
              .filter((r) => !r.is_deleted)
              .map((r) => decorate(c, r, id)),
          ]),
        ),
      };
    },
    async save(c, data, id, parent) {
      const rows = table(c, parent);
      const uniqueKey = parent
        ? c === "aliases"
          ? "alias_term"
          : referenceFields[c as (typeof related)[number]]
        : c === "roles"
          ? "profile_code"
          : "";
      if (
        uniqueKey &&
        data[uniqueKey] &&
        rows.some(
          (r) =>
            !r.is_deleted &&
            r.id !== id &&
            r[uniqueKey] === data[uniqueKey] &&
            (c !== "aliases" || r.locale === data.locale),
        )
      )
        throw new ApiError("duplicate", 409);
      if (id) {
        const row = find(c, id, parent);
        if (row.row_version !== data.row_version)
          throw new ApiError("stale", 409);
        Object.assign(row, data, { row_version: Number(row.row_version) + 1 });
        return { ...row };
      }
      const row = {
        id: crypto.randomUUID(),
        is_active: true,
        ...data,
        row_version: 1,
      };
      rows.push(row);
      return { ...row };
    },
    async remove(c, row, parent) {
      const saved = find(c, row.id, parent);
      if (saved.row_version !== row.row_version)
        throw new ApiError("stale", 409);
      Object.assign(saved, {
        is_deleted: true,
        is_active: false,
        row_version: Number(saved.row_version) + 1,
      });
    },
  };
}

let sharedPreview: Store | undefined;
export function getPreviewCatalogue() {
  return (sharedPreview ??= previewCatalogue());
}

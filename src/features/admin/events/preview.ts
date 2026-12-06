import { publicJobDetail } from "../../../api/discovery.api";
import type { Shift, ShiftBody } from "./shiftPlan";
import {
  intakeAction,
  type Lifecycle,
  type DirectoryFilters,
  multi,
  relation,
  size,
  type Entry,
  type Kind,
  type Lookup,
  type Option,
  type Payload,
} from "./data";
const named = (id: string, name_en: string, name_ar: string): Option => ({
  id,
  name_en,
  name_ar,
});
const countries = [
  named("sa", "Saudi Arabia", "السعودية"),
  named("eg", "Egypt", "مصر"),
  named("jo", "Jordan", "الأردن"),
];
export const sampleCategories = [
  named("operations", "Event operations", "عمليات الفعاليات"),
  named("technical", "Technical production", "الإنتاج التقني"),
];
const roles = [
  named("host", "Guest services host", "مضيف الزوار"),
  named("av", "AV technician", "فني صوت وصورة"),
  named("guide", "Visitor guide", "مرشد الزوار"),
];
const skills = [
  named("guests", "Guest communication", "التواصل مع الزوار"),
  named("team", "Team coordination", "تنسيق الفريق"),
  named("sound", "Audio setup", "تجهيز الصوت"),
  named("registration", "Guest registration", "تسجيل الزوار"),
  named("ticketing", "Ticket scanning", "مسح التذاكر"),
  named("wayfinding", "Wayfinding", "إرشاد الزوار"),
  named("queue", "Queue management", "إدارة الطوابير"),
  named("lighting", "Stage lighting", "إضاءة المسرح"),
  named("photography", "Photography", "التصوير الفوتوغرافي"),
  named("translation", "Interpretation", "الترجمة الفورية"),
  named("logistics", "Event logistics", "لوجستيات الفعاليات"),
  named("inventory", "Inventory tracking", "متابعة المخزون"),
  named("setup", "Exhibit setup", "تجهيز المعارض"),
  named("service", "Customer service", "خدمة العملاء"),
  named("safety", "First aid", "الإسعافات الأولية"),
];
const regions = [
  named("central", "Riyadh Region", "منطقة الرياض"),
  named("west", "Makkah Region", "منطقة مكة المكرمة"),
].map((row) => ({ ...row, country_id: "sa" }));
const cities = [
  named("riyadh", "Riyadh", "الرياض"),
  named("jeddah", "Jeddah", "جدة"),
].map((row, i) => ({ ...row, region_id: regions[i].id }));
const industries = [
  named("culture", "Culture", "الثقافة"),
  named("business", "Business events", "فعاليات الأعمال"),
];
const types = [
  named("exhibition", "Exhibition", "معرض"),
  named("festival", "Festival", "مهرجان"),
];
const catalog = {
  experience_level_id: [
    named("entry", "Entry level", "مبتدئ"),
    named("experienced", "Experienced", "ذو خبرة"),
    named("mid-career", "Mid-career", "متوسط الخبرة"),
    named("senior", "Senior", "خبير"),
  ],
  country_id: countries,
  nationality_ids: [
    ...countries,
    named("ae", "United Arab Emirates", "الإمارات العربية المتحدة"),
    named("bh", "Bahrain", "البحرين"),
    named("kw", "Kuwait", "الكويت"),
    named("om", "Oman", "عُمان"),
    named("qa", "Qatar", "قطر"),
    named("lb", "Lebanon", "لبنان"),
    named("ma", "Morocco", "المغرب"),
    named("tn", "Tunisia", "تونس"),
    named("in", "India", "الهند"),
    named("pk", "Pakistan", "باكستان"),
    named("ph", "Philippines", "الفلبين"),
    named("gb", "United Kingdom", "المملكة المتحدة"),
  ],
  region_id: regions,
  city_id: cities,
  taxonomy_role_id: roles,
  skill_ids: skills,
  taxonomy_industry_id: industries,
  taxonomy_event_type_id: types,
};
function seed() {
  const events: Entry[] = [
    named("expo", "Riyadh Design Exhibition", "معرض الرياض للتصميم"),
    named("coast", "Jeddah Coast Festival", "مهرجان ساحل جدة"),
    named("forum", "Riyadh Business Forum", "ملتقى الرياض للأعمال"),
  ].map((row, i) => ({
    ...row,
    country: countries[0],
    region: regions[i % 2],
    city: cities[i % 2],
    industry: industries[i === 2 ? 1 : 0],
    event_type: types[i % 2],
    description_en: [
      "A showcase of contemporary design in Riyadh.",
      "A coastal festival for visitors and families.",
      "A forum for Saudi businesses and industry leaders.",
    ][i],
    description_ar: [
      "معرض للتصميم المعاصر في الرياض.",
      "مهرجان ساحلي للزوار والعائلات.",
      "ملتقى للشركات السعودية وقادة القطاعات.",
    ][i],
    venue_name_en: ["Design Hall", "Waterfront Stage", "Forum Centre"][i],
    venue_name_ar: ["قاعة التصميم", "مسرح الواجهة البحرية", "مركز الملتقى"][i],
    timezone: "Asia/Riyadh",
    starts_on: "2027-03-" + (12 + i * 4),
    ends_on: "2027-03-" + (14 + i * 4),
    row_version: 1,
    publication_status: "draft",
  }));
  const jobs = events.flatMap((event, i) =>
    [0, 1].map((j): Entry => {
      const role = roles[(i + j) % roles.length];
      return {
        id: event.id + "-" + j,
        title_en: event.name_en + " · " + role.name_en,
        title_ar: event.name_ar + " · " + role.name_ar,
        role,
        experience_level: catalog.experience_level_id[(i + j + 1) % catalog.experience_level_id.length],
        category: sampleCategories[Number(role.id === "av")],
        country: event.country,
        region: event.region,
        city: event.city,
        event_type: event.event_type,
        event: named(event.id, event.name_en!, event.name_ar!),
        overview_en: "Welcome visitors and support the event team.",
        overview_ar: "استقبال الزوار ودعم فريق الفعالية.",
        schedule_mode: "single_period",
        timezone: "Asia/Riyadh",
        work_starts_at: event.starts_on + "T09:00:00+03:00",
        work_ends_at: event.starts_on + "T17:00:00+03:00",
        headcount_required: 4 + j,
        pay_amount: 250 + j * 50,
        pay_basis: "per_shift",
        currency_code: "SAR",
        pay_is_visible: true,
        industry: event.industry,
        venue_name_en: event.venue_name_en,
        venue_name_ar: event.venue_name_ar,
        skills: [skills[1], skills[role.id === "av" ? 2 : 0]],
        nationalities: [countries[0], countries[1 + j]],
        row_version: 1,
        publication_status: "draft",
      };
    }),
  );
  events[0].publication_status = "published";
  Object.assign(jobs[1], {
    schedule_mode: "shift_based",
    work_starts_at: null,
    work_ends_at: null,
    headcount_required: null,
    experience_level: catalog.experience_level_id[0],
    applications_open_at: "2027-02-01T09:00:00+03:00",
    application_deadline_at: "2027-03-10T17:00:00+03:00",
    shifts: ["Morning", "Evening"].map((name, i) => ({
      ...named("sample-shift-" + i, name, i ? "المساء" : "الصباح"),
      occurrences: (i ? [12] : [12, 14]).map((day, j) => ({
        id: "sample-date-" + i + "-" + day,
        starts_at: "2027-03-" + day + (i ? "T17:00" : "T08:00") + ":00+03:00",
        ends_at: "2027-03-" + day + (i ? "T22:00" : "T16:00") + ":00+03:00",
        break_minutes: i ? 30 : 60,
        headcount_required: i ? 3 : j ? 6 : 4,
        status: "scheduled",
      })),
    })),
  });
  return { events, jobs };
}
type Database = Record<Kind, Entry[]>;
const storageKey = "matloob:m07:sample-drafts:v1";
function read(): Database {
  const raw =
    typeof window !== "undefined" && window.sessionStorage.getItem(storageKey);
  return raw ? JSON.parse(raw) : seed();
}
export function publishedPreviewRecords() {
  const db = read();
  const events = db.events.filter(event => event.publication_status === "published");
  const ids = new Set(events.map(event => event.id));
  const jobs = db.jobs.filter(job => job.publication_status === "published" && job.event && ids.has(job.event.id));
  return {events, jobs};
}
export function previewJobTargets() {
  return read().jobs.map((job) =>
    named(
      job.id,
      job.title_en || job.role?.name_en || "Untitled draft",
      job.title_ar || job.role?.name_ar || "مسودة بلا عنوان",
    ),
  );
}
function choices(key: Lookup, parent?: string): Option[] {
  if (key === "event_id")
    return read()
      .events.filter((e) =>
        ["draft", "published"].includes(e.publication_status),
      )
      .map((e) => named(e.id, e.name_en ?? "", e.name_ar ?? ""));
  if (key === "region_id")
    return regions.filter((r) => r.country_id === parent);
  if (key === "city_id") return cities.filter((c) => c.region_id === parent);
  return catalog[key];
}
function changeShifts(job: Entry, edit: (shifts: Shift[]) => Shift[]) {
  const db = read();
  const current = db.jobs.find((row) => row.id === job.id);
  if (!current || current.row_version !== job.row_version)
    throw new Error("Sample draft changed");
  const updated = {
    ...current,
    shifts: edit(current.shifts ?? []),
    row_version: current.row_version + 1,
  };
  db.jobs = db.jobs.map((row) => (row.id === job.id ? updated : row));
  window.sessionStorage.setItem(storageKey, JSON.stringify(db));
  return updated;
}
type AuditEntry = {
  status_dimension: string;
  from_status: string;
  to_status: string;
  changed_at: string;
  reason: string;
  actor_email: string;
};
function sampleHistory(id: string): AuditEntry[] {
  return JSON.parse(
    window.sessionStorage.getItem(storageKey + ":history:" + id) ?? "[]",
  );
}
function intakeOpen(row: Entry) {
  const now = Date.now();
  return (
    row.publication_status === "published" &&
    (row.application_control ?? "automatic") === "automatic" &&
    Date.parse(String(row.applications_open_at)) <= now &&
    now < Date.parse(String(row.application_deadline_at))
  );
}
function log(
  id: string,
  dimension: string,
  from: string,
  to: string,
  reason: string,
) {
  window.sessionStorage.setItem(
    storageKey + ":history:" + id,
    JSON.stringify([
      {
        status_dimension: dimension,
        from_status: from,
        to_status: to,
        changed_at: new Date().toISOString(),
        reason,
        actor_email: "",
      },
      ...sampleHistory(id),
    ]),
  );
}
export const previewStore = {
  async transition(kind: Kind, row: Entry, action: Lifecycle, reason: string) {
    const intake = intakeAction(action);
    const next = intake
      ? action
      : (
          {
            publish: "published",
            unschedule: "draft",
            archive: "archived",
            cancel: "cancelled",
          } as Record<string, string>
        )[action];
    const result = await previewStore.save(
      kind,
      intake
        ? { application_control: next }
        : {
            publication_status: next,
            publish_at: null,
            ...(action === "publish"
              ? { published_at: new Date().toISOString() }
              : {}),
          },
      row,
    );
    log(
      row.id,
      intake ? "application_control" : "publication",
      String(
        intake
          ? (row.application_control ?? "automatic")
          : row.publication_status,
      ),
      next,
      reason,
    );
    return result;
  },
  async history(id: string) {
    return sampleHistory(id);
  },
  async changes(id: string, page: number) {
    const entries = sampleHistory(id).map((x) => ({
      ...x,
      record_type: "job_opportunity",
      record_id: id,
      operation: "UPDATE",
      fields: [
        x.status_dimension === "publication"
          ? "publication_status"
          : "application_control",
      ],
    }));
    return {
      items: entries.slice((page - 1) * size, page * size),
      pagination: {
        total_items: entries.length,
        has_next: page * size < entries.length,
      },
    };
  },
  async workerPreview(id: string) {
    const row = await previewStore.detail("jobs", id);
    const blank = { id: "", name_en: "", name_ar: "" };
    return publicJobDetail.parse({
      ...row,
      role: row.role ?? blank,
      category: row.category ?? blank,
      subcategory: row.subcategory ?? blank,
      schedule_mode: row.schedule_mode ?? "single_period",
      timezone: row.timezone ?? "Asia/Riyadh",
      applications_are_open: intakeOpen(row),
      application_status: intakeOpen(row) ? "open" : row.application_control === "paused" ? "paused" :
        row.application_control !== "closed" && Date.parse(String(row.applications_open_at)) > Date.now() ? "upcoming" : "closed",
      gender_is_strict: !!row.gender_is_strict,
      nationality_is_strict: !!row.nationality_is_strict,
      skills: row.skills ?? [],
      nationalities: row.nationalities ?? [],
      compensation:
        row.pay_is_visible === false || row.pay_amount == null
          ? null
          : {
              amount: String(row.pay_amount),
              basis: row.pay_basis,
              currency: {
                code: row.currency_code ?? "SAR",
                name_en: "",
                name_ar: "",
              },
            },
      shifts: (row.shifts ?? [])
        .map((s) => ({
          ...s,
          occurrences: s.occurrences.filter((o) => o.status === "scheduled"),
        }))
        .filter((s) => s.occurrences.length),
    });
  },
  async publishJob(job: Entry, publishAt?: string, reason?: string) {
    const db = read(),
      current = db.jobs.find((row) => row.id === job.id);
    if (!current || current.row_version !== job.row_version)
      throw new Error("Sample draft changed");
    const next = {
      ...current,
      publication_status: publishAt ? "scheduled" : "published",
      publish_at: publishAt ?? null,
      published_at: publishAt ? null : new Date().toISOString(),
      row_version: current.row_version + 1,
    };
    log(
      job.id,
      "publication",
      current.publication_status,
      next.publication_status,
      reason ?? "",
    );
    db.jobs = db.jobs.map((row) => (row.id === job.id ? next : row));
    window.sessionStorage.setItem(storageKey, JSON.stringify(db));
    return next;
  },
  async saveShift(job: Entry, body: ShiftBody, id?: string) {
    return changeShifts(job, (shifts) => {
      const previous = shifts.find((s) => s.id === id);
      const dates = body.occurrences.map((o) => ({
        ...o,
        id: o.id ?? crypto.randomUUID(),
        status: "scheduled",
      }));
      const shift = {
        ...body,
        id: id ?? crypto.randomUUID(),
        occurrences: [
          ...(previous?.occurrences ?? []).filter(
            (o) => !dates.some((d) => d.id === o.id),
          ),
          ...dates,
        ],
      };
      return previous
        ? shifts.map((s) => (s.id === id ? shift : s))
        : [...shifts, shift];
    });
  },
  async cancelOccurrence(job: Entry, id: string) {
    return changeShifts(job, (shifts) =>
      shifts.map((s) => ({
        ...s,
        occurrences: s.occurrences.map((o) =>
          o.id === id ? { ...o, status: "cancelled" } : o,
        ),
      })),
    );
  },
  choices: async (key: Lookup, parent?: string) => choices(key, parent),
  async list(
    kind: Kind,
    search: string,
    page: number,
    event?: string,
    status?: string,
    filters: DirectoryFilters = {},
  ) {
    const rows = read()[kind].filter(
      (row) =>
        Object.entries(filters).every(([k, v]) => {
          if (k === "applications_open") return String(intakeOpen(row)) === v;
          const related = row[k.replace(/_id$/, "")] as Option | undefined;
          return Array.isArray(v) && v.includes(related?.id ?? "");
        }) &&
        (!status || row.publication_status === status) &&
        (!event || row.event?.id === event) &&
        (!search ||
          [
            row.name_en,
            row.name_ar,
            row.title_en,
            row.title_ar,
            row.role?.name_en,
            row.role?.name_ar,
          ].some((name) => name?.toLowerCase().includes(search.toLowerCase()))),
    );
    return {
      items: rows.slice((page - 1) * size, page * size),
      pagination: {
        total_items: rows.length,
        has_next: page * size < rows.length,
      },
    };
  },
  async detail(kind: Kind, id: string) {
    const entry = read()[kind].find((row) => row.id === id);
    if (!entry) throw new Error("Missing sample");
    return entry;
  },
  async save(kind: Kind, body: Payload, entry?: Entry) {
    const db = read();
    const current = db[kind].find((r) => r.id === entry?.id);
    if (entry && current?.row_version !== entry.row_version)
      throw new Error("Sample draft changed");
    const row: Entry = {
      ...current,
      id: entry?.id ?? crypto.randomUUID(),
      publication_status: current?.publication_status ?? "draft",
      row_version: (entry?.row_version ?? 0) + 1,
    };
    for (const [key, value] of Object.entries(body)) {
      if (key in relation) {
        const field = key as keyof typeof relation;
        const options =
          field === "region_id"
            ? regions
            : field === "city_id"
              ? cities
              : choices(field);
        row[relation[field]] = options.find((o) => o.id === value) ?? null;
      } else if (key in multi) {
        const field = key as keyof typeof multi;
        row[multi[field]] = choices(field).filter(
          (o) => Array.isArray(value) && value.includes(o.id),
        );
      } else row[key] = value;
    }
    db[kind] = current
      ? db[kind].map((r) => (r.id === row.id ? row : r))
      : [row, ...db[kind]];
    if (kind === "events")
      db.jobs = db.jobs.map((job) =>
        job.event?.id === row.id
          ? {
              ...job,
              event: named(row.id, row.name_en ?? "", row.name_ar ?? ""),
            }
          : job,
      );
    window.sessionStorage.setItem(storageKey, JSON.stringify(db));
    return row;
  },
};

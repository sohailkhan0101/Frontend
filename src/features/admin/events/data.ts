import { z } from "zod";
import { publicJobDetail } from "../../../api/discovery.api";
import { request } from "../../../api/client";
import type { ShiftBody } from "./shiftPlan";

export type Kind = "events" | "jobs";
export const option = z.object({
  id: z.string(),
  name_en: z.string(),
  name_ar: z.string().nullish(),
  country_id: z.string().optional(),
  region_id: z.string().nullish(),
});
export type Option = z.infer<typeof option>;
export const record = z
  .object({
    id: z.string(),
    row_version: z.number(),
    publication_status: z.string(),
    name_en: z.string().nullish(),
    name_ar: z.string().nullish(),
    title_en: z.string().nullish(),
    title_ar: z.string().nullish(),
    event: option.nullish(),
    role: option.nullish(),
    industry: option.nullish(),
    country: option.nullish(),
    region: option.nullish(),
    city: option.nullish(),
    event_type: option.nullish(),
    experience_level: option.nullish(),
    category: option.nullish(),
    subcategory: option.nullish(),
    compensation: z
      .object({
        amount: z.string().nullish(),
        basis: z.string().nullish(),
        currency: z.object({
          code: z.string(),
          name_en: z.string(),
          name_ar: z.string(),
        }),
      })
      .nullish(),
    shifts: z
      .array(
        option.extend({
          instructions_en: z.string().nullish(),
          instructions_ar: z.string().nullish(),
          occurrences: z.array(
            z.object({
              id: z.string(),
              starts_at: z.string(),
              ends_at: z.string(),
              break_minutes: z.number(),
              headcount_required: z.number(),
              status: z.string(),
            }),
          ),
        }),
      )
      .optional(),
    skills: option.array().optional(),
    nationalities: option.array().optional(),
    starts_on: z.string().nullish(),
    ends_on: z.string().nullish(),
  })
  .passthrough();
export type Entry = z.infer<typeof record>;
export type Payload = Record<
  string,
  string | number | boolean | null | string[]
>;
export const relation = {
  experience_level_id: "experience_level",
  event_id: "event",
  country_id: "country",
  region_id: "region",
  city_id: "city",
  taxonomy_event_type_id: "event_type",
  taxonomy_industry_id: "industry",
  taxonomy_role_id: "role",
} as const;
export type Relation = keyof typeof relation;
export type Lookup = Relation | "skill_ids" | "nationality_ids";
export const multi = {
  skill_ids: "skills",
  nationality_ids: "nationalities",
} as const;

export function draftFrom(entry?: Entry): Payload {
  if (!entry) return {};
  const values: Payload = {};
  for (const [field, value] of Object.entries(entry)) {
    if (
      typeof value === "string" &&
      (field.endsWith("_en") ||
        field.endsWith("_ar") ||
        ["starts_on", "ends_on"].includes(field))
    )
      values[field] = value;
  }
  for (const key of [
    "is_featured",
    "timezone",
    "schedule_mode",
    "work_starts_at",
    "work_ends_at",
    "headcount_required",
    "applications_open_at",
    "application_deadline_at",
    "pay_is_visible",
    "gender_preference",
    "gender_is_strict",
    "nationality_is_strict",
    "minimum_experience_years",
    "maximum_experience_years",
    "pay_amount",
    "pay_basis",
    "currency_code",
  ]) {
    const v = entry[key];
    if (
      typeof v === "boolean" ||
      typeof v === "number" ||
      typeof v === "string"
    )
      values[key] = v;
  }
  if (entry.compensation)
    Object.assign(values, {
      pay_amount: entry.compensation.amount,
      pay_basis: entry.compensation.basis,
      currency_code: entry.compensation.currency.code,
    });
  for (const [key, field] of Object.entries(relation))
    values[key] = entry[field]?.id ?? null;
  for (const [key, field] of Object.entries(multi))
    values[key] = entry[field]?.map((item) => item.id) ?? [];
  return values;
}
const paged = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    pagination: z.object({ total_items: z.number(), has_next: z.boolean() }),
  });
export const size = 12;
export type Lifecycle =
  | "publish"
  | "unschedule"
  | "cancel"
  | "archive"
  | "paused"
  | "automatic"
  | "closed";
export const filterFields = [
  "role_id",
  "category_id",
  "industry_id",
  "event_id",
  "region_id",
  "city_id",
  "experience_level_id",
] as const;
export type DirectoryFilters = Partial<
  Record<(typeof filterFields)[number], string[]>
> & { applications_open?: string };
export const intakeAction = (action: Lifecycle) =>
  ["automatic", "closed", "paused"].includes(action);
const historyItem = z.object({
  status_dimension: z.string(),
  changed_by_user_id: z.string().nullish(),
  from_status: z.string().nullish(),
  to_status: z.string(),
  reason: z.string().nullish(),
  changed_at: z.string(),
  actor_email: z.string().nullish(),
});
const changeItem = z.object({
  record_type: z.string(),
  record_id: z.string(),
  operation: z.string(),
  fields: z.array(z.string()),
  changed_at: z.string(),
  reason: z.string().nullish(),
  actor_email: z.string().nullish(),
});
export function validRelease(deadline: unknown, at?: string, now = Date.now()) {
  const release = at ? Date.parse(at) : now;
  return (!at || release > now) && release < Date.parse(String(deadline));
}
export const live = {
  transition(kind: Kind, row: Entry, action: Lifecycle, reason: string) {
    const intake = intakeAction(action);
    return request(
      {
        url:
          "/admin/" +
          kind +
          "/" +
          encodeURIComponent(row.id) +
          "/" +
          (intake ? "application-control" : action),
        method: intake ? "PATCH" : "POST",
        data: {
          row_version: row.row_version,
          ...(intake ? { application_control: action } : {}),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      },
      record,
      "access",
      false,
    );
  },
  workerPreview: (id: string) =>
    request(
      { url: "/admin/jobs/" + encodeURIComponent(id) + "/preview" },
      publicJobDetail,
      "access",
    ),
  history: (id: string) =>
    request(
      { url: "/admin/jobs/" + encodeURIComponent(id) + "/history" },
      historyItem.array(),
      "access",
    ),
  changes: (id: string, page: number) =>
    request(
      {
        url: "/admin/jobs/" + encodeURIComponent(id) + "/changes",
        params: { page, page_size: size },
      },
      paged(changeItem),
      "access",
    ),

  publishJob(job: Entry, publishAt?: string, reason?: string) {
    return request(
      {
        url:
          "/admin/jobs/" +
          encodeURIComponent(job.id) +
          (publishAt ? "/schedule" : "/publish"),
        method: "POST",
        data: {
          row_version: job.row_version,
          ...(publishAt ? { publish_at: publishAt } : {}),
          ...(reason?.trim() ? { reason: reason.trim() } : {}),
        },
      },
      record,
      "access",
      false,
    );
  },
  saveShift(job: Entry, body: ShiftBody, id?: string) {
    const base = "/admin/jobs/" + encodeURIComponent(job.id) + "/shifts";
    return request(
      {
        url: id ? base + "/" + encodeURIComponent(id) : base,
        method: id ? "PATCH" : "POST",
        data: { ...body, row_version: job.row_version },
      },
      record,
      "access",
      false,
    );
  },
  cancelOccurrence(job: Entry, id: string) {
    return request(
      {
        url:
          "/admin/jobs/" +
          encodeURIComponent(job.id) +
          "/occurrences/" +
          encodeURIComponent(id) +
          "/cancel",
        method: "POST",
        data: { row_version: job.row_version },
      },
      record,
      "access",
      false,
    );
  },
  list(
    kind: Kind,
    search: string,
    page: number,
    event?: string,
    status?: string,
    filters: DirectoryFilters = {},
  ) {
    return request(
      {
        url: "/admin/" + kind,
        params: {
          search: search || undefined,
          page,
          page_size: size,
          ...filters,
          event_id: event ?? filters.event_id,
          status,
        },
        paramsSerializer: { indexes: null },
      },
      paged(record),
      "access",
    );
  },
  detail(kind: Kind, id: string) {
    return request(
      { url: "/admin/" + kind + "/" + encodeURIComponent(id) },
      record,
      "access",
    );
  },
  save(kind: Kind, body: Payload, entry?: Entry) {
    return request(
      {
        url:
          "/admin/" + kind + (entry ? "/" + encodeURIComponent(entry.id) : ""),
        method: entry ? "PATCH" : "POST",
        data: entry ? { ...body, row_version: entry.row_version } : body,
      },
      record,
      "access",
      false,
    );
  },
  async settings() {
    const namedCode = z.object({
      code: z.string(),
      name_en: z.string(),
      name_ar: z.string(),
    });
    const [currencies, options] = await Promise.all([
      request(
        { url: "/reference-data/currencies" },
        namedCode.array(),
        "access",
      ),
      request(
        { url: "/admin/jobs/options" },
        z.record(z.string(), namedCode.array()),
        "access",
      ),
    ]);
    return { currencies, options: Object.values(options).flat() };
  },
  async choices(key: Lookup, parent?: string): Promise<Option[]> {
    if (key === "taxonomy_role_id" || key === "event_id") {
      const url =
        key === "event_id" ? "/admin/jobs/event-options" : "/taxonomy/roles";
      const items: Option[] = [];
      for (let page = 1; ; page++) {
        const result = await request(
          { url, params: { page, page_size: 50 } },
          paged(option),
          "access",
        );
        items.push(...result.items);
        if (!result.pagination.has_next) return items;
      }
    }
    if (key === "experience_level_id")
      return request(
        { url: "/reference-data/experience-levels" },
        option.array(),
        "access",
      );
    if (key === "taxonomy_industry_id")
      return request({ url: "/taxonomy/industries" }, option.array(), "access");
    const [url, property] = {
      country_id: ["/reference-data/countries", "countries"],
      nationality_ids: ["/reference-data/countries", "countries"],
      region_id: ["/reference-data/regions", "regions"],
      city_id: ["/reference-data/cities", "cities"],
      taxonomy_event_type_id: ["/taxonomy/event-types", "event_types"],
      skill_ids: ["/taxonomy/skills", "skills"],
    }[key];
    const params =
      key === "region_id"
        ? { country_id: parent }
        : key === "city_id"
          ? { region_id: parent }
          : undefined;
    const result = await request(
      { url, params },
      z.object({ [property]: option.array() }),
      "access",
    );
    return result[property];
  },
};

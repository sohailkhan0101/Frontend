import { z } from "zod";
import { request } from "../../../api/client";

export type Kind = "events" | "jobs";
export const option = z.object({
  id: z.string(),
  name_en: z.string(),
  name_ar: z.string().nullish(),
  country_id: z.string().optional(),
  region_id: z.string().optional(),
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
    skills: option.array().optional(),
    nationalities: option.array().optional(),
    starts_on: z.string().nullish(),
    ends_on: z.string().nullish(),
  })
  .passthrough();
export type Entry = z.infer<typeof record>;
export type Payload = Record<string, string | number | null | string[]>;
export const relation = {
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
export const live = {
  list(kind: Kind, search: string, page: number, event?: string) {
    return request(
      {
        url: "/admin/" + kind,
        params: {
          search: search || undefined,
          page,
          page_size: size,
          event_id: event,
        },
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

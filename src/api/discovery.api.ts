import { z } from "zod";
import { request } from "./client";
import { session } from "../stores/session";

const text = z.string().nullish();
const named = z.object({ id: z.string(), name_en: z.string(), name_ar: text });
export type Named = z.infer<typeof named>;
const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: item.array(),
    pagination: z.object({
      page: z.number(),
      page_size: z.number().optional(),
      has_previous: z.boolean().optional(),
      total_pages: z.number(),
      total_items: z.number(),
      has_next: z.boolean(),
    }),
  });
const compensation = z.object({
  amount: text,
  basis: text,
  currency: named.omit({ id: true }).extend({ code: z.string() }),
});
const card = z.object({
  id: z.string(),
  title_en: text,
  title_ar: text,
  role: named,
  category: named,
  subcategory: named,
  event: named.nullish(),
  city: named.nullish(),
  venue_name_en: text,
  venue_name_ar: text,
  timezone: z.string(),
  schedule_mode: z.enum(["single_period", "shift_based"]),
  work_starts_at: text,
  work_ends_at: text,
  applications_open_at: text,
  application_deadline_at: text,
  applications_are_open: z.boolean(),
  application_status: z
    .enum(["upcoming", "open", "paused", "closed"])
    .optional(),
  is_featured: z.boolean().optional(),
  job_code: text,
  compensation: compensation.nullish(),
});
export const publicJobDetail = card.extend({
  industry: named.nullish(),
  event_type: named.nullish(),
  country: named.nullish(),
  region: named.nullish(),
  location_details_en: text,
  location_details_ar: text,
  headcount_required: z.number().nullish(),
  overview_en: text,
  overview_ar: text,
  responsibilities_en: text,
  responsibilities_ar: text,
  required_abilities_en: text,
  required_abilities_ar: text,
  preferred_candidate_en: text,
  preferred_candidate_ar: text,
  additional_requirements_en: text,
  additional_requirements_ar: text,
  credential_requirements_en: text,
  credential_requirements_ar: text,
  experience_level: named.nullish(),
  minimum_experience_years: z.number().nullish(),
  maximum_experience_years: z.number().nullish(),
  gender_preference: text,
  gender_is_strict: z.boolean(),
  nationality_is_strict: z.boolean(),
  skills: named.array(),
  nationalities: named.array(),
  shifts: named
    .extend({
      instructions_en: text,
      instructions_ar: text,
      occurrences: z
        .object({
          id: z.string(),
          starts_at: z.string(),
          ends_at: z.string(),
          break_minutes: z.number().default(0),
          headcount_required: z.number(),
          status: z.string(),
        })
        .array(),
    })
    .array(),
});
const event = named.extend({
  description_en: text,
  description_ar: text,
  industry: named,
  event_type: named.nullish(),
  country: named,
  region: named.nullish(),
  city: named.nullish(),
  venue_name_en: text,
  venue_name_ar: text,
  starts_on: text,
  ends_on: text,
  timezone: z.string(),
});
export type PublicJob = z.infer<typeof card>;
export type FilterKind = "roles" | "categories" | "industries";
export const dimensions = {
  role_id: "roles",
  category_id: "categories",
  industry_id: "industries",
  event_id: "events",
  region_id: "regions",
  city_id: "cities",
  experience_level_id: "experience_levels",
} as const;
export type Dimension = keyof typeof dimensions;
export type JobFilters = Partial<Record<Dimension, string[]>> & {
  search?: string;
  browse_role_id?: string;
  view?: "all" | "recommended" | "closing_soon";
};
const menus = z.object({
  roles: named.array(),
  categories: named.array(),
  industries: named.array(),
  events: named.array(),
  regions: named.array(),
  cities: named.array(),
  experience_levels: named.array(),
  applications_open: z.boolean().array(),
});
const discoveryAccess = () =>
  session.get().kind === "access" ? "access" : "public";
export const discoveryApi = {
  jobs: (
    filters: JobFilters,
    page: number,
    signal?: AbortSignal,
    options: {
      sort?: "latest";
      include_featured?: true;
      page_size?: number;
    } = {},
  ) =>
    request(
      {
        url: "/jobs",
        params: {
          ...filters,
          ...options,
          page,
          page_size: options.page_size ?? 16,
        },
        paramsSerializer: { indexes: null },
        signal,
      },
      pageOf(card).extend({ featured: card.array().optional() }),
      discoveryAccess(),
    ),
  menus: (filters: JobFilters, signal?: AbortSignal) =>
    request(
      {
        url: "/jobs/filters",
        params: filters,
        paramsSerializer: { indexes: null },
        signal,
      },
      menus,
      discoveryAccess(),
    ),
  browseRoles: (signal?: AbortSignal) =>
    request(
      { url: "/workers/me/browse-roles", signal },
      z
        .object({
          browse_role_id: z.string(),
          name_en: z.string(),
          name_ar: text,
        })
        .array(),
      "access",
    ),
  job: (id: string, signal?: AbortSignal) =>
    request(
      { url: "/jobs/" + encodeURIComponent(id), signal },
      publicJobDetail,
      "public",
    ),
  events: (search: string, page: number, signal?: AbortSignal) =>
    request(
      {
        url: "/events",
        params: { search: search || undefined, page, page_size: 16 },
        signal,
      },
      pageOf(event),
      "public",
    ),
  event: (id: string, signal?: AbortSignal) =>
    request(
      { url: "/events/" + encodeURIComponent(id), signal },
      event,
      "public",
    ),
  options: (
    kind: FilterKind,
    search: string,
    page: number,
    signal?: AbortSignal,
  ) =>
    request(
      {
        url: "/jobs/filters/" + kind,
        params: {
          search: search || undefined,
          page,
          page_size: kind === "roles" ? 8 : 50,
        },
        signal,
      },
      pageOf(named),
      "public",
    ),
  eligibility: (id: string, signal?: AbortSignal) =>
    request(
      {
        url: "/jobs/" + encodeURIComponent(id) + "/application-eligibility",
        signal,
      },
      z.object({
        can_apply: z.boolean(),
        code: z.string(),
        message: z.string(),
        taxonomy_role_id: z.string(),
        application_id: text,
      }),
      "access",
    ),
};

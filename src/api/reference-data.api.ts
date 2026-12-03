import { z } from "zod";
import { request } from "./client";

const locationSchema = z.object({
  id: z.uuid(),
  name_en: z.string(),
  name_ar: z.string().nullable(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
});
const countrySchema = locationSchema.extend({
  iso2: z.string(),
  iso3: z.string(),
  nationality_name_en: z.string().nullable(),
  nationality_name_ar: z.string().nullable(),
  dial_code: z.string().nullable(),
});
const regionSchema = locationSchema.extend({
  country_id: z.uuid(),
  code: z.string(),
});
const citySchema = regionSchema.extend({ region_id: z.uuid().nullable() });
export type LocationOption = z.infer<typeof locationSchema>;

// Active, non-deleted reference lists are public. Do not attach a registration token.
export const referenceDataApi = {
  countries: (signal?: AbortSignal, search?: string) =>
    request(
      {
        method: "GET",
        url: "/reference-data/countries",
        params: search ? { search } : undefined,
        signal,
      },
      z.object({ countries: z.array(countrySchema) }),
      "public",
    ),
  regions: (countryId?: string, signal?: AbortSignal, search?: string) =>
    request(
      {
        method: "GET",
        url: "/reference-data/regions",
        params: { country_id: countryId, search },
        signal,
      },
      z.object({ regions: z.array(regionSchema) }),
      "public",
    ),
  cities: (
    countryId?: string,
    regionId?: string,
    signal?: AbortSignal,
    search?: string,
  ) =>
    request(
      {
        method: "GET",
        url: "/reference-data/cities",
        params: { country_id: countryId, region_id: regionId, search },
        signal,
      },
      z.object({ cities: z.array(citySchema) }),
      "public",
    ),
};

const namedChoice = z.object({
  id: z.uuid(),
  name_en: z.string(),
  name_ar: z.string().nullable(),
});
export const workerReferenceApi = {
  banks: (countryId: string, signal?: AbortSignal) =>
    request(
      {
        url: "/reference-data/banks",
        params: { country_id: countryId },
        signal,
      },
      namedChoice.array(),
      "public",
    ),
  identityTypes: (signal?: AbortSignal) =>
    request(
      { url: "/reference-data/identity-document-types", signal },
      namedChoice
        .extend({
          code: z.enum(["national_id", "iqama", "passport"]),
          applies_to: z.enum(["citizen", "resident", "international", "any"]),
          requires_expiry: z.boolean(),
        })
        .array(),
      "public",
    ),
  searchLocations: (search: string, signal?: AbortSignal) =>
    request(
      {
        url: "/reference-data/search",
        params: { search, limit_per_type: 3 },
        signal,
      },
      z
        .object({
          id: z.uuid(),
          type: z.enum(["country", "region", "city"]),
          label: z.string(),
          country_id: z.uuid(),
          region_id: z.uuid().nullable(),
          city_id: z.uuid().nullable(),
        })
        .array(),
      "public",
    ),
};

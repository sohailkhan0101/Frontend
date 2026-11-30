import { z } from "zod";
import { ApiError, request } from "./client";
import { roleSchema } from "./taxonomy.api";
export const workPreferenceSchema = z.object({
  id: z.uuid(),
  taxonomy_role_id: z.uuid(),
  role: roleSchema,
  preference_rank: z.literal(1),
  experience_years: z
    .union([z.number(), z.string().regex(/^\d+(\.\d+)?$/)])
    .transform(Number)
    .nullable(),
  row_version: z.number().int().positive(),
});
export type WorkPreference = z.infer<typeof workPreferenceSchema>;
export const workPreferencesApi = {
  get: async () => {
    try {
      return await request(
        { url: "/workers/me/role-preferences" },
        workPreferenceSchema,
        "access",
      );
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        error.code === "role_preference_not_found"
      )
        return null;
      throw error;
    }
  },
  save: (roleId: string, experience: number | null, rowVersion?: number) =>
    request(
      {
        method: rowVersion ? "PATCH" : "POST",
        url: "/workers/me/role-preferences",
        data: {
          taxonomy_role_id: roleId,
          experience_years: experience,
          ...(rowVersion ? { row_version: rowVersion } : {}),
        },
      },
      workPreferenceSchema,
      "access",
    ),
};


const locationSchedule = z.object({
  city_ids: z.array(z.uuid()),
  cities: z.array(
    z.object({
      id: z.uuid(),
      name_en: z.string(),
      name_ar: z.string().nullable(),
    }),
  ),
  time_periods: z.array(z.enum(["morning", "night"])),
  row_version: z.number().int(),
});
export type LocationSchedule = z.infer<typeof locationSchedule>;
export const locationScheduleApi = {
  get: () =>
    request(
      { url: "/workers/me/work-preferences" },
      locationSchedule,
      "access",
    ),
  save: (
    current: LocationSchedule,
    city_ids: string[],
    time_periods: LocationSchedule["time_periods"],
  ) => {
    const created =
      current.city_ids.length > 0 || current.time_periods.length > 0;
    return request(
      {
        url: "/workers/me/work-preferences",
        method: created ? "PATCH" : "POST",
        data: { city_ids, time_periods, row_version: current.row_version },
      },
      locationSchedule,
      "access",
      false,
    );
  },
};

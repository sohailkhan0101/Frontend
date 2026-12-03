import { z } from "zod";
import { request } from "./client";
import { progressSchema } from "../types/auth";
export const lookupSchema = z.object({
  id: z.uuid(),
  name_en: z.string(),
  name_ar: z.string().nullable(),
  is_active: z.boolean(),
});
export const educationLevelSchema = lookupSchema.extend({ code: z.string() });
export const educationSchema = z.object({
  id: z.uuid(),
  education_level_id: z.uuid(),
  row_version: z.number().int().positive(),
  specialization: z.string().nullable(),
  institution_name: z.string().nullable(),
  completion_year: z.number().nullable(),
  country_id: z.string().nullable(),
  certificate_document_id: z.string().nullable(),
});
export const proficiencySchema = z.enum([
  "basic",
  "elementary",
  "working",
  "advanced",
  "fluent",
]);
export function proficiencyLabel(value: z.infer<typeof proficiencySchema>) {
  if (value === "working") return "workingProficiency";
  if (value === "fluent") return "fluentProficiency";
  return value;
}
export const languageSchema = z.object({
  id: z.uuid(),
  language_id: z.uuid(),
  is_native: z.boolean().optional(),
  language: lookupSchema,
  proficiency_level: proficiencySchema,
  row_version: z.number().int().positive(),
});
export const noContent = z.unknown().transform(() => undefined);
export type Education = z.infer<typeof educationSchema>;
export type Language = z.infer<typeof languageSchema>;
export type Lookup = z.infer<typeof lookupSchema>;
export type EducationLevel = z.infer<typeof educationLevelSchema>;
export const skillsApi = {
  levels: () =>
    request(
      { url: "/reference-data/education-levels" },
      z.object({ education_levels: z.array(educationLevelSchema) }),
      "public",
    ),
  languageOptions: () =>
    request(
      { url: "/reference-data/languages" },
      z.object({ languages: z.array(lookupSchema) }),
      "public",
    ),
  educations: () =>
    request(
      { url: "/workers/me/educations" },
      z.object({ educations: z.array(educationSchema) }),
      "access",
    ),
  languages: () =>
    request(
      { url: "/workers/me/languages" },
      z.object({ languages: z.array(languageSchema) }),
      "access",
    ),
  saveEducation: (level: string, saved?: Education) =>
    request(
      {
        url: `/workers/me/educations${saved ? `/${saved.id}` : ""}`,
        method: saved ? "PATCH" : "POST",
        data: {
          education_level_id: level,
          ...(saved ? { row_version: saved.row_version } : {}),
        },
      },
      educationSchema,
      "access",
    ),
  updateEducation: (
    saved: Education,
    changes: Partial<Omit<Education, "id" | "row_version">>,
  ) =>
    request(
      {
        url: `/workers/me/educations/${saved.id}`,
        method: "PATCH",
        data: { ...changes, row_version: saved.row_version },
      },
      educationSchema,
      "access",
    ),
  saveLanguage: (
    reference: string,
    proficiency: Language["proficiency_level"],
    saved?: Language,
    native?: boolean,
  ) =>
    request(
      {
        url: `/workers/me/languages${saved ? `/${saved.id}` : ""}`,
        method: saved ? "PATCH" : "POST",
        data: {
          language_id: reference,
          proficiency_level: proficiency,
          ...(native !== undefined ? { is_native: native } : !saved ? { is_native: false } : {}),
          ...(saved ? { row_version: saved.row_version } : {}),
        },
      },
      languageSchema,
      "access",
    ),
  deleteEducation: (record: Education) =>
    request(
      {
        url: `/workers/me/educations/${record.id}`,
        method: "DELETE",
        params: { row_version: record.row_version },
      },
      noContent,
      "access",
    ),
  deleteLanguage: (record: Language) =>
    request(
      {
        url: `/workers/me/languages/${record.id}`,
        method: "DELETE",
        params: { row_version: record.row_version },
      },
      noContent,
      "access",
    ),
  completeEducation: () =>
    request(
      { url: "/onboarding/me/education/complete", method: "POST" },
      progressSchema,
      "access",
    ),
  completeLanguages: () =>
    request(
      { url: "/onboarding/me/languages/complete", method: "POST" },
      progressSchema,
      "access",
    ),
};

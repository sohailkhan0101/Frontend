export const educationKeys = [
  "education_level_id",
  "institution_name",
  "specialization",
  "country_id",
  "completion_year",
  "certificate_document_id",
] as const;

export type EducationKey = (typeof educationKeys)[number];
export function isEducationKey(key: string): key is EducationKey {
  return educationKeys.some((field) => field === key);
}

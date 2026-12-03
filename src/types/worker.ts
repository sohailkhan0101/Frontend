import { z } from "zod";

const decimal = z
  .union([z.number(), z.string().regex(/^\d+(\.\d+)?$/)])
  .transform(Number);
export const workerSchema = z.object({
  id: z.uuid(),
  full_name_en: z.string().nullable(),
  full_name_ar: z.string().nullable(),
  gender: z.enum(["Male", "Female"]),
  date_of_birth: z.string().nullable(),
  nationality_country_id: z.uuid(),
  residence_country_id: z.uuid(),
  region_id: z.uuid(),
  city_id: z.uuid(),
  height_cm: decimal,
  weight_kg: decimal,
  row_version: z.number().int().positive(),
  profile_status: z.string(),
});
export const identitySchema = z.object({
  expires_on: z.string().nullish(),
  id: z.uuid(),
  identity_type: z.enum(["national_id", "iqama", "passport"]),
  identity_type_name_en: z.string(),
  identity_type_name_ar: z.string().nullable(),
  document_number_masked: z.string(),
  row_version: z.number().int().positive(),
});
// Only the worker's own identity endpoint can supply an editable number.
export const editableIdentitySchema = identitySchema
  .extend({
    document_number: z.string().nullish(),
    document_number_masked: z.string().optional(),
  })
  .refine(
    (identity) =>
      !!(identity.document_number_masked || identity.document_number),
  );
export const healthSchema = z.object({
  id: z.uuid(),
  has_disability: z.boolean(),
  has_chronic_condition: z.boolean(),
  disability_report_document_id: z.uuid().nullable(),
  chronic_condition_report_document_id: z.uuid().nullable(),
  row_version: z.number().int().positive(),
});
export const documentTypeSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name_en: z.string(),
  name_ar: z.string().nullable(),
  allowed_mime_types: z.array(z.string()),
  max_size_bytes: z.number().int().positive(),
  requires_expiry: z.boolean(),
});
export const documentSchema = z.object({
  id: z.uuid(),
  document_type_id: z.uuid(),
  file_status: z.string(),
  original_filename: z.string(),
  mime_type: z.string(),
  size_bytes: z.number().int().nonnegative(),
  uploaded_at: z.string(),
  issued_on: z.string().nullable(),
  expires_on: z.string().nullable(),
  row_version: z.number().int().positive(),
});
export type Worker = z.infer<typeof workerSchema>;
export type Identity = z.infer<typeof editableIdentitySchema>;
export type Health = z.infer<typeof healthSchema>;
export type WorkerDocument = z.infer<typeof documentSchema>;
export type DocumentType = z.infer<typeof documentTypeSchema>;
export type PersonalPayload = Pick<
  Worker,
  | "full_name_en"
  | "full_name_ar"
  | "gender"
  | "date_of_birth"
  | "nationality_country_id"
  | "residence_country_id"
  | "region_id"
  | "city_id"
  | "height_cm"
  | "weight_kg"
>;
export type IdentityPayload = {
  expires_on?: string | null;
  identity_type: Identity["identity_type"];
  document_number?: string;
};
export type HealthPayload = Omit<Health, "id" | "row_version">;

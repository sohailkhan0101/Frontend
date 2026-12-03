import { z } from "zod";

export const scopeSchema = z.enum(["role", "job", "both"]);
export type Scope = z.infer<typeof scopeSchema>;
export type TargetScope = Exclude<Scope, "both">;
export const formats = [
  "short_text",
  "paragraph",
  "single_select",
  "multi_select",
  "boolean",
  "integer",
  "decimal",
  "date",
  "file",
] as const;
export const formatSchema = z.enum(formats);
export type Format = z.infer<typeof formatSchema>;
export const statusSchema = z.enum(["draft", "published", "retired"]);
export const namedSchema = z.object({
  name_en: z.string(),
  name_ar: z.string(),
});
export const lookupSchema = namedSchema.extend({ code: z.string() });
const localized = z.string().nullish();
export const questionSchema = z.object({
  question_key: z.string(),
  source_template_version_id: z.string().nullish(),
  question_type: formatSchema,
  text_en: z.string(),
  text_ar: z.string(),
  help_en: localized,
  help_ar: localized,
  section_title_en: localized,
  section_title_ar: localized,
  is_required: z.boolean().default(false),
  is_sensitive: z.boolean().default(false),
  visibility_group: z.string().nullish(),
  validation_rules: z
    .object({
      min_length: z.number().nullish(),
      max_length: z.number().nullish(),
      minimum: z.number().nullish(),
      maximum: z.number().nullish(),
      min_items: z.number().nullish(),
      max_items: z.number().nullish(),
    })
    .default({}),
  options: z
    .array(
      z.object({
        option_key: z.string(),
        value_code: z.string(),
        label_en: z.string(),
        label_ar: z.string(),
        language_id: z.string().nullish(),
        country_id: z.string().nullish(),
        taxonomy_credential_id: z.string().nullish(),
      }),
    )
    .default([]),
});
export type Question = z.infer<typeof questionSchema>;
export type Option = Question["options"][number];
export const groupSchema = z.object({
  key: z.string(),
  match_mode: z.enum(["all", "any"]),
  conditions: z.array(
    z.object({
      source_key: z.string(),
      operator: z.string(),
      option_key: z.string().nullish(),
      comparison_value: z.unknown().optional(),
    }),
  ),
});
export type Group = z.infer<typeof groupSchema>;
export type Condition = Group["conditions"][number];
export const blueprintSchema = z.object({
  title_en: localized,
  title_ar: localized,
  instructions_en: localized,
  instructions_ar: localized,
  questions: z.array(questionSchema).default([]),
  groups: z.array(groupSchema).default([]),
  eligibility: z
    .array(
      z.object({
        group: z.string(),
        is_strict: z.boolean(),
        failure_message_en: z.string(),
        failure_message_ar: z.string(),
      }),
    )
    .default([]),
});
export type Blueprint = z.infer<typeof blueprintSchema>;
export const categorySchema = namedSchema.extend({
  id: z.string(),
  usage_scope: scopeSchema,
  description_en: localized,
  description_ar: localized,
  is_active: z.boolean().default(true),
});
export type Category = z.infer<typeof categorySchema>;
export const versionSchema = z.object({
  version_id: z.string(),
  version_number: z.number(),
  status: statusSchema,
  usage_scope: scopeSchema,
});
export const bankSettingsSchema = z.object({
  row_version: z.number(),
  category_ids: z.array(z.string()),
  is_active: z.boolean(),
});
export const formSettingsSchema = z.object({
  row_version: z.number(),
  name_en: localized,
  name_ar: localized,
  is_active: z.boolean(),
  is_reusable: z.boolean(),
});
export const bankRowSchema = versionSchema.extend({
  id: z.string(),
  created_at: localized,
  text_en: z.string(),
  text_ar: z.string(),
  question_type: formatSchema.optional(),
  category_ids: z.array(z.string()).optional(),
  is_active: z.boolean().optional(),
});
export const formRowSchema = versionSchema.extend({
  id: z.string(),
  name_en: localized,
  name_ar: localized,
  title_en: localized,
  title_ar: localized,
  is_active: z.boolean().optional(),
  is_reusable: z.boolean().optional(),
});
export const bankDetailSchema = bankRowSchema.extend({
  row_version: z.number(),
  question: questionSchema,
  settings: bankSettingsSchema,
});
export const formDetailSchema = formRowSchema.extend({
  row_version: z.number(),
  blueprint: blueprintSchema,
  settings: formSettingsSchema,
});
export type BankDetail = z.infer<typeof bankDetailSchema>;
export type FormDetail = z.infer<typeof formDetailSchema>;
export type BankRow = z.infer<typeof bankRowSchema>;
export type FormRow = z.infer<typeof formRowSchema>;

export const attachmentSchema = z.object({
  id: z.string(),
  version_id: z.string(),
  version_number: z.number(),
  is_required: z.boolean(),
  name_en: localized,
  name_ar: localized,
  title_en: localized,
  title_ar: localized,
});
export type Attachment = z.infer<typeof attachmentSchema>;
export type Target = { scope: TargetScope; id: string; label: string };
export type Attach = {
  scope: TargetScope;
  target_id: string;
  is_required: boolean;
};
export type Action = "publish" | "revise" | "retire";
export const lookupsSchema = z.object({
  answer_formats: z.array(
    lookupSchema.extend({ code: formatSchema, operators: z.array(z.string()) }),
  ),
  operators: z.array(lookupSchema),
  usage_scopes: z.array(lookupSchema),
  match_modes: z.array(lookupSchema),
  eligibility_modes: z.array(lookupSchema),
  version_statuses: z.array(lookupSchema),
});
export type Lookups = z.infer<typeof lookupsSchema>;
export const referenceSchema = z
  .object({ id: z.string(), name_en: localized, name_ar: localized })
  .transform(({ id, name_en, name_ar }) => ({
    id,
    name_en: name_en ?? name_ar ?? "",
    name_ar: name_ar ?? name_en ?? "",
  }));
export type Reference = z.infer<typeof referenceSchema>;
export type ReferenceKind =
  "language_id" | "country_id" | "taxonomy_credential_id";
export const referenceKinds: ReferenceKind[] = [
  "language_id",
  "country_id",
  "taxonomy_credential_id",
];
export type References = Record<ReferenceKind, Reference[]>;
export type Filters = {
  q?: string;
  scope?: Scope;
  status?: z.infer<typeof statusSchema>;
  category_id?: string;
  library?: boolean;
  page: number;
  page_size: number;
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
};
export const blankBlueprint: Blueprint = {
  questions: [],
  groups: [],
  eligibility: [],
};
export function newQuestion(): Question {
  return {
    question_key: crypto.randomUUID(),
    question_type: "short_text",
    text_en: "",
    text_ar: "",
    is_required: false,
    is_sensitive: false,
    validation_rules: {},
    options: [],
  };
}
export function importQuestion(
  source: BankDetail,
  key: string = crypto.randomUUID(),
): Question {
  return {
    ...structuredClone(source.question),
    question_key: key,
    visibility_group: null,
    source_template_version_id: source.version_id,
  };
}

export function refreshBankPlacement(
  blueprint: Blueprint,
  placement: Question,
  latest: BankDetail,
): Blueprint {
  const refreshed: Question = {
    ...importQuestion(latest, placement.question_key),
    visibility_group: placement.visibility_group,
    is_required: placement.is_required,
    section_title_en: placement.section_title_en,
    section_title_ar: placement.section_title_ar,
  };
  // Keep authored conditions so the editor can flag and repair removed options.
  return {
    ...blueprint,
    questions: blueprint.questions.map((q) =>
      q.question_key === placement.question_key ? refreshed : q,
    ),
  };
}

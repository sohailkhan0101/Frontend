import {
  skillsApi,
  type Education,
  type Language,
  type EducationLevel,
  type Lookup,
} from "../../../api/skills.api";
import { documentsApi } from "../../../api/documents.api";
import type { DocumentType, WorkerDocument } from "../../../types/worker";
import { ApiError, apiError } from "../../../api/client";
import { validReportFile } from "../personal-details/HealthReportUpload";
export type EducationDraft = { key: string; level: string; saved?: Education };
export type LanguageDraft = {
  key: string;
  language: string;
  native?: boolean;
  proficiency: Language["proficiency_level"] | "";
  saved?: Language;
};
export type CredentialDraft = {
  key: string;
  type: string;
  file?: File;
  saved?: WorkerDocument;
};
export type SkillsState = {
  educations: EducationDraft[];
  languages: LanguageDraft[];
  credentials: CredentialDraft[];
  levels: EducationLevel[];
  languageOptions: Lookup[];
  types: DocumentType[];
  removedEducation: Education[];
  removedLanguages: Language[];
  removedDocuments: WorkerDocument[];
};
export async function loadSkills(): Promise<SkillsState> {
  const [levels, options, education, languages, documents, types] =
    await Promise.all([
      skillsApi.levels(),
      skillsApi.languageOptions(),
      skillsApi.educations(),
      skillsApi.languages(),
      documentsApi.list(),
      documentsApi.types(),
    ]);
  const credentialTypes = types.document_types.filter((type) =>
    [
      "resume",
      "certificate",
      "certification",
      "qualification_certificate",
      "accreditation",
    ].includes(type.code),
  );
  return {
    levels: levels.education_levels.filter(
      (level) =>
        level.is_active ||
        education.educations.some((row) => row.education_level_id === level.id),
    ),
    languageOptions: options.languages,
    types: credentialTypes,
    educations: education.educations.map((saved) => ({
      key: saved.id,
      level: saved.education_level_id,
      saved,
    })),
    languages: languages.languages.map((saved) => ({
      key: saved.id,
      language: saved.language_id,
      native: saved.is_native,
      proficiency: saved.proficiency_level,
      saved,
    })),
    credentials: documents.documents
      .filter((doc) =>
        credentialTypes.some((type) => type.id === doc.document_type_id),
      )
      .map((saved) => ({
        key: saved.id,
        type: saved.document_type_id,
        saved,
      })),
    removedEducation: [],
    removedLanguages: [],
    removedDocuments: [],
  };
}
export type SkillsErrors = Record<
  string,
  import("../../../i18n/messages").MessageKey
>;
export function skillsFieldErrors(draft: SkillsState): SkillsErrors {
  const errors: SkillsErrors = {};
  for (const row of draft.educations)
    if (!row.level) errors[`${row.key}.level`] = "requiredField";
  const languages = new Map<string, string>();
  for (const row of draft.languages) {
    if (!row.language) errors[`${row.key}.language`] = "requiredField";
    if (!row.proficiency) errors[`${row.key}.proficiency`] = "requiredField";
    const other = languages.get(row.language);
    if (row.language && other) {
      errors[`${row.key}.language`] = "duplicateLanguage";
      errors[`${other}.language`] = "duplicateLanguage";
    }
    if (row.language) languages.set(row.language, row.key);
  }
  for (const row of draft.credentials) {
    const type = draft.types.find((type) => type.id === row.type);
    if (!type) errors[`${row.key}.type`] = "requiredField";
    if ((!row.saved || row.saved.document_type_id !== row.type) && !row.file)
      errors[`${row.key}.file`] = "credentialFileRequired";
    else if (row.file && type && !validReportFile(row.file, type))
      errors[`${row.key}.file`] = "reportFileInvalid";
  }
  return errors;
}
export function validateSkills(draft: SkillsState) {
  const errors = skillsFieldErrors(draft);
  if (Object.keys(errors).length)
    throw new ApiError("skills_incomplete", 422, 0, errors);
}
async function rowWrite<T>(
  key: string,
  fields: Record<string, string>,
  fallback: string,
  action: () => Promise<T>,
): Promise<T> {
  try {
    return await action();
  } catch (problem) {
    const error = apiError(problem);
    if (
      [400, 413, 422].includes(error.status) ||
      error.code === "worker_language_conflict"
    ) {
      const mapped = Object.keys(error.fields)
        .map((field) => fields[field])
        .filter(Boolean);
      error.fields = Object.fromEntries(
        (mapped.length ? mapped : [fallback]).map((field) => [
          `${key}.${field}`,
          error.code === "worker_language_conflict"
            ? "duplicateLanguage"
            : "checkField",
        ]),
      );
    }
    throw error;
  }
}
// Checkpoint each successful write in the live draft so retries never recreate completed rows.
export async function saveSkills(draft: SkillsState, checkpoint: () => void) {
  while (draft.removedEducation.length) {
    await skillsApi.deleteEducation(draft.removedEducation[0]);
    draft.removedEducation.shift();
    checkpoint();
  }
  for (const row of draft.educations)
    if (!row.saved || row.level !== row.saved.education_level_id) {
      row.saved = await rowWrite(
        row.key,
        { education_level_id: "level" },
        "level",
        () => skillsApi.saveEducation(row.level, row.saved),
      );
      checkpoint();
    }
  for (const row of draft.credentials) {
    if (!row.saved || row.saved.document_type_id !== row.type) {
      if (!row.file) throw new ApiError("skills_incomplete", 422);
      const old = row.saved;
      const file = row.file;
      row.saved = await rowWrite(
        row.key,
        { document_type_id: "type", file: "file" },
        "file",
        () => documentsApi.upload(row.type, file),
      );
      row.file = undefined;
      if (old) draft.removedDocuments.push(old);
      checkpoint();
    } else {
      if (row.file) {
        const saved = row.saved,
          file = row.file;
        row.saved = await rowWrite(row.key, { file: "file" }, "file", () =>
          documentsApi.replace(saved, file),
        );
        row.file = undefined;
        checkpoint();
      }
    }
  }
  while (draft.removedDocuments.length) {
    await documentsApi.remove(draft.removedDocuments[0]);
    draft.removedDocuments.shift();
    checkpoint();
  }
  await skillsApi.completeEducation();
  while (draft.removedLanguages.length) {
    await skillsApi.deleteLanguage(draft.removedLanguages[0]);
    draft.removedLanguages.shift();
    checkpoint();
  }
  for (const row of draft.languages) {
    if (!row.proficiency) throw new ApiError("skills_incomplete", 422);
    if (
      !row.saved ||
      row.language !== row.saved.language_id ||
      row.proficiency !== row.saved.proficiency_level ||
      (row.native !== undefined && row.native !== row.saved.is_native)
    ) {
      const proficiency = row.proficiency;
      row.saved = await rowWrite(
        row.key,
        { language_id: "language", proficiency_level: "proficiency" },
        "language",
        () => skillsApi.saveLanguage(row.language, proficiency, row.saved, row.native),
      );
      checkpoint();
    }
  }
  return skillsApi.completeLanguages();
}

import { afterEach, expect, it, vi } from "vitest";
import {
  loadSkills,
  saveSkills,
  validateSkills,
  type SkillsState,
} from "./skills.service";
import { skillsApi, type Education } from "../../../api/skills.api";
import { documentsApi } from "../../../api/documents.api";
import { ApiError } from "../../../api/client";
const id = "a0af8f41-c6c3-4b28-b357-a1c0bd54c317";
function draft(): SkillsState {
  return {
    educations: [],
    languages: [],
    credentials: [],
    levels: [],
    languageOptions: [],
    types: [],
    removedEducation: [],
    removedLanguages: [],
    removedDocuments: [],
  };
}
const saved: Education = {
  id,
  education_level_id: id,
  row_version: 2,
  specialization: null,
  institution_name: null,
  country_id: null,
  completion_year: null,
  certificate_document_id: null,
};
afterEach(() => vi.restoreAllMocks());
it("completes optional empty sections in education-then-language order", async () => {
  const order: string[] = [];
  vi.spyOn(skillsApi, "completeEducation").mockImplementation(async () => {
    order.push("education");
    return {} as never;
  });
  vi.spyOn(skillsApi, "completeLanguages").mockImplementation(async () => {
    order.push("languages");
    return {} as never;
  });
  await saveSkills(draft(), () => {});
  expect(order).toEqual(["education", "languages"]);
});
it("keeps successful row IDs after a later failure and never repeats that create", async () => {
  const value = draft();
  value.educations = [
    { key: "first", level: id },
    { key: "second", level: id },
  ];
  const create = vi
    .spyOn(skillsApi, "saveEducation")
    .mockResolvedValueOnce(saved)
    .mockRejectedValueOnce(new ApiError("validation_error", 422))
    .mockResolvedValueOnce({
      ...saved,
      id: "b0af8f41-c6c3-4b28-b357-a1c0bd54c317",
    });
  vi.spyOn(skillsApi, "completeEducation").mockResolvedValue({} as never);
  vi.spyOn(skillsApi, "completeLanguages").mockResolvedValue({} as never);
  await expect(saveSkills(value, () => {})).rejects.toMatchObject({
    status: 422,
    fields: { "second.level": "checkField" },
  });
  expect(value.educations[0].saved?.id).toBe(id);
  await saveSkills(value, () => {});
  expect(create).toHaveBeenCalledTimes(3);
});
it("keeps a successful replacement version when a later completion fails", async () => {
  const value = draft();
  const doc = {
    id,
    document_type_id: id,
    file_status: "uploaded",
    original_filename: "test.png",
    mime_type: "image/png",
    size_bytes: 1,
    uploaded_at: "2026-01-01",
    issued_on: null,
    expires_on: null,
    row_version: 1,
  };
  value.credentials = [
    {
      key: "file",
      type: id,
      file: new File(["test"], "test.png"),
      saved: doc,
    },
  ];
  const replace = vi
    .spyOn(documentsApi, "replace")
    .mockResolvedValue({ ...doc, id: "successor", row_version: 2 });
  vi.spyOn(skillsApi, "completeEducation")
    .mockRejectedValueOnce(new ApiError("validation_error", 422))
    .mockResolvedValue({} as never);
  vi.spyOn(skillsApi, "completeLanguages").mockResolvedValue({} as never);
  await expect(saveSkills(value, () => {})).rejects.toBeDefined();
  await saveSkills(value, () => {});
  expect(replace).toHaveBeenCalledTimes(1);
  expect(value.credentials[0].saved).toMatchObject({ id: "successor", row_version: 2 });
  expect(value.credentials[0].file).toBeUndefined();
});
it("deletes a removed language before adding its replacement", async () => {
  const value = draft(),
    order: string[] = [];
  value.removedLanguages = [
    {
      id,
      language_id: id,
      language: { id, name_en: "English", name_ar: null, is_active: true },
      proficiency_level: "basic",
      row_version: 1,
    },
  ];
  value.languages = [{ key: "new", language: id, proficiency: "advanced" }];
  vi.spyOn(skillsApi, "completeEducation").mockResolvedValue({} as never);
  vi.spyOn(skillsApi, "deleteLanguage").mockImplementation(async () => {
    order.push("delete");
  });
  vi.spyOn(skillsApi, "saveLanguage").mockImplementation(async () => {
    order.push("create");
    return {} as never;
  });
  vi.spyOn(skillsApi, "completeLanguages").mockResolvedValue({} as never);
  await saveSkills(value, () => {});
  expect(order).toEqual(["delete", "create"]);
});
it("rejects incomplete rows and duplicate language references before writes", () => {
  const value = draft();
  validateSkills(value);
  value.languages = [
    { key: "1", language: id, proficiency: "basic" },
    { key: "2", language: id, proficiency: "advanced" },
  ];
  expect(() => validateSkills(value)).toThrow("skills_incomplete");
  value.languages = [];
  value.educations = [{ key: "1", level: "" }];
  expect(() => validateSkills(value)).toThrow("skills_incomplete");
});

it("returns stable field keys for every invalid row and both duplicate languages", () => {
  const value = draft();
  value.educations = [{ key: "e1", level: "" }];
  value.languages = [
    { key: "l1", language: id, proficiency: "" },
    { key: "l2", language: id, proficiency: "basic" },
  ];
  value.credentials = [{ key: "c1", type: "" }];
  try {
    validateSkills(value);
    throw Error("Expected validation");
  } catch (error) {
    expect(error).toMatchObject({
      fields: {
        "e1.level": "requiredField",
        "l1.proficiency": "requiredField",
        "l1.language": "duplicateLanguage",
        "l2.language": "duplicateLanguage",
        "c1.type": "requiredField",
        "c1.file": "credentialFileRequired",
      },
    });
  }
});
it("includes Resume in restored credentials and does not expose editable dates", async () => {
  vi.spyOn(skillsApi, "levels").mockResolvedValue({ education_levels: [] });
  vi.spyOn(skillsApi, "languageOptions").mockResolvedValue({ languages: [] });
  vi.spyOn(skillsApi, "educations").mockResolvedValue({ educations: [] });
  vi.spyOn(skillsApi, "languages").mockResolvedValue({ languages: [] });
  const type = {
    id,
    code: "resume",
    name_en: "Resume",
    name_ar: null,
    allowed_mime_types: ["image/png"],
    max_size_bytes: 100,
    requires_expiry: false,
  };
  vi.spyOn(documentsApi, "types").mockResolvedValue({ document_types: [type] });
  vi.spyOn(documentsApi, "list").mockResolvedValue({
    documents: [
      {
        id,
        document_type_id: id,
        file_status: "uploaded",
        original_filename: "resume.png",
        mime_type: "image/png",
        size_bytes: 1,
        uploaded_at: "2026-01-01",
        issued_on: "2025-01-01",
        expires_on: "2030-01-01",
        row_version: 1,
      },
    ],
  });
  const value = await loadSkills();
  expect(value.types[0].code).toBe("resume");
  expect(value.credentials).toHaveLength(1);
  expect(value.credentials[0]).not.toHaveProperty("issued");
  expect(value.credentials[0].saved?.issued_on).toBe("2025-01-01");
  const update = vi.spyOn(documentsApi, "update");
  vi.spyOn(skillsApi, "completeEducation").mockResolvedValue({} as never);
  vi.spyOn(skillsApi, "completeLanguages").mockResolvedValue({} as never);
  await saveSkills(value, () => {});
  expect(update).not.toHaveBeenCalled();
});
it("uploads a new Resume without invented or null date fields", async () => {
  const value = draft(),
    file = new File(["test"], "resume.png");
  value.credentials = [{ key: "r1", type: id, file }];
  const upload = vi
    .spyOn(documentsApi, "upload")
    .mockResolvedValue({ id, document_type_id: id, row_version: 1 } as never);
  vi.spyOn(skillsApi, "completeEducation").mockResolvedValue({} as never);
  vi.spyOn(skillsApi, "completeLanguages").mockResolvedValue({} as never);
  await saveSkills(value, () => {});
  expect(upload).toHaveBeenCalledWith(id, file);
});

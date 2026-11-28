import type { MessageKey } from "../../../i18n/messages";
export type EducationEntry = { id: string; level: MessageKey | "" };
export type LanguageEntry = {
  id: string;
  language: MessageKey | "";
  proficiency: MessageKey | "";
};
export type CredentialEntry = {
  id: string;
  type: string;
};
export type SkillsDraft = {
  educations: EducationEntry[];
  setEducations: (items: EducationEntry[]) => void;
  languages: LanguageEntry[];
  setLanguages: (items: LanguageEntry[]) => void;
  credentials: CredentialEntry[];
  setCredentials: (items: CredentialEntry[]) => void;
  files: Record<string, File | undefined>;
  setFile: (id: string, file: File | undefined) => void;
};
export const educationLevels = [
  "secondary",
  "diploma",
  "bachelor",
  "master",
] as const;
export const languageOptions = ["arabic", "english", "hindi", "urdu"] as const;
export const proficiencyOptions = [
  "basic",
  "intermediate",
  "advanced",
  "fluent",
] as const;

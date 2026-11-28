import { createContext, useContext, useState, type ReactNode } from "react";
import type { MessageKey } from "../i18n/messages";
import type { VisualState } from "./screens";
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
type Context = {
  values: Record<string, string>;
  set: (key: string, value: string) => void;
  files: Record<string, File | undefined>;
  setFile: (key: string, file: File | undefined) => void;
  educations: EducationEntry[];
  setEducations: (items: EducationEntry[]) => void;
  languages: LanguageEntry[];
  setLanguages: (items: LanguageEntry[]) => void;
  credentials: CredentialEntry[];
  setCredentials: (items: CredentialEntry[]) => void;
  state: VisualState;
  setState: (state: VisualState) => void;
  notice: MessageKey | null;
  notify: (message: MessageKey) => void;
  dismiss: () => void;
  reset: () => void;
};
const PreviewContext = createContext<Context | null>(null);
export function PreviewProvider({ children }: { children: ReactNode }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [educations, setEducations] = useState<EducationEntry[]>([]);
  const [languages, setLanguages] = useState<LanguageEntry[]>([
    { id: crypto.randomUUID(), language: "", proficiency: "" },
  ]);
  const [credentials, setCredentials] = useState<CredentialEntry[]>([]);
  const [state, setState] = useState<VisualState>("defaultState");
  const [notice, setNotice] = useState<MessageKey | null>(null);
  return (
    <PreviewContext.Provider
      value={{
        values,
        set: (key, value) => setValues((old) => ({ ...old, [key]: value })),
        files,
        setFile: (key, file) => setFiles((old) => ({ ...old, [key]: file })),
        educations,
        setEducations,
        languages,
        setLanguages,
        credentials,
        setCredentials,
        state,
        setState,
        notice,
        notify: setNotice,
        dismiss: () => setNotice(null),
        reset: () => {
          setValues({});
          setFiles({});
          setEducations([]);
          setLanguages([]);
          setCredentials([]);
          setState("defaultState");
          setNotice("cleared");
        },
      }}
    >
      {children}
    </PreviewContext.Provider>
  );
}
export function usePreview() {
  const context = useContext(PreviewContext);
  if (!context) throw new Error("Development preview provider missing");
  return context;
}

import type { MessageKey } from "../i18n/messages";
export const screens = [
  { id: "language", label: "language", group: 0 },
  { id: "signup", label: "signup", group: 0 },
  { id: "personal", label: "about", group: 0 },
  { id: "work", label: "workSkills", group: 1 },
  { id: "questionnaire", label:"roleQuestionnaire",group:2 },
  { id: "payment", label: "payment", group: 2 },
  { id: "review", label: "review", group: 3 },
  { id: "confirmation", label: "confirmation", group: 3 },
  { id: "profile", label: "myProfile", group: 3 },
  { id: "login", label: "signin", group: 0 },
  { id: "phone-login", label: "phoneLogin", group: 0 },
  { id: "phone-otp", label: "phoneOtp", group: 0 },
  { id: "forgot-password", label: "forgotTitle", group: 0 },
  { id: "reset-password", label: "reset", group: 0 },
  { id: "states", label: "states", group: 0 },
  { id: "splash", label: "splashPreview", group: 4 },
  { id: "jobs", label: "jobsList", group: 4 },
  { id: "job-detail", label: "jobDetail", group: 4 },
  { id: "apply-gate", label: "applyGate", group: 4 },
  { id: "jobs-states", label: "jobsStates", group: 4 },
] as const satisfies readonly {
  id: string;
  label: MessageKey;
  group: number;
}[];
export type ScreenId = (typeof screens)[number]["id"];
export const groups: {
  label: MessageKey;
  description: MessageKey;
  route: ScreenId;
}[] = [
  { label: "about", description: "aboutCombinedDesc", route: "personal" },
  { label: "workSkills", description: "skillsDesc", route: "work" },
  { label:"roleQuestionnaire",description:"roleQuestionnaire",route:"questionnaire" },
  { label: "payment", description: "paymentDesc", route: "payment" },
  { label: "review", description: "reviewDesc", route: "review" },
];
// Older preview links lead into the combined pages, never a second wizard.
export const legacyScreens: Record<
  string,
  { screen: ScreenId; section?: string }
> = {
  "email-verification": { screen: "signup" },
  "phone-verification": { screen: "signup" },
  identity: { screen: "personal", section: "identity" },
  health: { screen: "personal", section: "health" },
  education: { screen: "work", section: "education" },
  credentials: { screen: "work", section: "credentials" },
  languages: { screen: "work", section: "languages" },
};
export const visualStates = [
  "defaultState",
  "empty",
  "loading",
  "disabled",
  "error",
  "success",
  "fileSelected",
  "uploadError",
  "validation",
  "conflict",
  "expired",
] as const;
export type VisualState = (typeof visualStates)[number];

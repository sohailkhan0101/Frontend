import type { Progress } from "../../types/auth";

export const JOBS_HOME = "/jobs";

export const pagePaths = [
  "/onboarding/personal",
  "/onboarding/work",
  "/onboarding/payment",
  "/onboarding/review",
] as const;
export function progressDestination(progress: Progress) {
  if (!progress.verification_complete) return "/register";
  if (progress.status !== "in_progress") return "/profile";
  const paths: Record<string, string> = {
    personal: pagePaths[0],
    work_preferences: pagePaths[1],
    payment: pagePaths[2],
    review_submit: pagePaths[3],
    personal_details: pagePaths[0],
    work_role: pagePaths[1],
    education_documents: `${pagePaths[1]}#education`,
    languages: `${pagePaths[1]}#languages`,
    payment_details: pagePaths[2],
    review_submission: pagePaths[3],
  };
  return paths[progress.current_step || ""] || "/start";
}

export function hasSelectedLanguage(value: string | null) {
  return value === "ar" || value === "en";
}

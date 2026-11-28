import type { Progress } from "../../types/auth";

export const JOBS_HOME = "/jobs";

export const pagePaths = [
  "/onboarding/personal",
  "/onboarding/work",
  "/onboarding/payment",
  "/onboarding/review",
] as const;
export function progressDestination(progress: Progress) {
  if (progress.status !== "in_progress") return "/profile";
  if (!progress.verification_complete) return "/register";
  const paths: Record<string, string> = {
    personal_details: pagePaths[0],
    work_role: pagePaths[1],
    education_documents: `${pagePaths[1]}#education`,
    languages: `${pagePaths[1]}#languages`,
    payment_details: pagePaths[2],
    review_submission: pagePaths[3],
  };
  return paths[progress.current_step || ""] || pagePaths[0];
}

/**
 * Returns "/language" when no language has been chosen yet (neither preferred_locale nor matloob-language exists in localStorage),
 * and JOBS_HOME when one has. Safely handles unavailable localStorage.
 */
export function nextAfterSplash(storage?: Storage | null): string {
  try {
    const s =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!s) return "/language";
    const pref = s.getItem("preferred_locale");
    const matloob = s.getItem("matloob-language");
    const hasChosen =
      Boolean((pref && (pref === "en" || pref === "ar")) ||
      (matloob && (matloob === "en" || matloob === "ar")));
    return hasChosen ? JOBS_HOME : "/language";
  } catch {
    return "/language";
  }
}


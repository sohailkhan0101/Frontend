import type { Progress } from "../../types/auth";

// One displayed page can represent several backend steps.
const pageSteps = [
  ["personal_details"],
  ["work_role", "education_documents", "languages"],
  ["payment_details"],
  ["review_submission"],
] as const;

export function completedPages(
  progress?: Pick<Progress, "steps"> & Partial<Pick<Progress, "current_step">>,
) {
  const currentIndex = pageSteps.findIndex((codes) =>
    codes.some((code) => code === progress?.current_step),
  );
  return pageSteps.map(
    (codes, index) =>
      (currentIndex > index &&
        !progress?.steps.some(
          (step) =>
            step.status === "reopened" &&
            codes.some((code) => code === step.code),
        )) ||
      codes.every((code) =>
        progress?.steps.some(
          (step) => step.code === code && step.status === "completed",
        ),
      ),
  );
}

import { expect, it } from "vitest";
import type { Progress } from "../../types/auth";
import { completedPages } from "./onboarding-progress";

function progress(states: Record<string, Progress["steps"][number]["status"]>) {
  return {
    steps: Object.entries(states).map(([code, status], order) => ({
      code,
      status,
      order,
      name: code,
      is_required: true,
    })),
  };
}

it("restores completed About you without marking partially saved Work & skills complete", () => {
  expect(
    completedPages(
      progress({
        personal_details: "completed",
        work_role: "completed",
        education_documents: "not_started",
        languages: "not_started",
      }),
    ),
  ).toEqual([true, false, false, false]);
});

it("supports completed indicators for every consolidated page", () => {
  expect(
    completedPages(
      progress({
        personal_details: "completed",
        work_role: "completed",
        education_documents: "completed",
        languages: "completed",
        payment_details: "completed",
        review_submission: "completed",
      }),
    ),
  ).toEqual([true, true, true, true]);
});

it("does not show completion for missing or reopened steps", () => {
  expect(completedPages()).toEqual([false, false, false, false]);
  expect(
    completedPages(
      progress({
        personal_details: "reopened",
        work_role: "completed",
        education_documents: "completed",
        languages: "reopened",
      }),
    ),
  ).toEqual([false, false, false, false]);
});

it("opens Work when the server has advanced there and preserves explicitly reopened steps", () => {
  expect(
    completedPages({ ...progress({}), current_step: "work_role" })[0],
  ).toBe(true);
  expect(
    completedPages({
      ...progress({ personal_details: "reopened" }),
      current_step: "work_role",
    })[0],
  ).toBe(false);
});

import { expect, it } from "vitest";
import { progressDestination } from "./routing";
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

it("returns a worker to Payment with the four current backend sections", () => {
  const saved = {
    session_id: "6e1776b4-2b11-4229-b577-09bc21a886d4",
    email: "worker@example.test",
    phone_e164: "+966551234678",
    email_verified: true,
    phone_verified: true,
    verification_complete: true,
    status: "in_progress",
    current_step: "payment",
    submitted_at: null,
    ...progress({
      personal: "completed",
      work_preferences: "completed",
      payment: "in_progress",
      review_submit: "not_started",
    }),
  };
  expect(completedPages(saved)).toEqual([true, true, false, false]);
  expect(progressDestination(saved)).toBe("/onboarding/payment");
  expect(progressDestination({ ...saved, current_step: "review_submit" })).toBe(
    "/onboarding/review",
  );
  expect(progressDestination({ ...saved, current_step: "unknown" })).toBe(
    "/start",
  );
  expect(progressDestination({ ...saved, verification_complete: false })).toBe(
    "/register",
  );
});

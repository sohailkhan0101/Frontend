import { expect, it } from "vitest";
import { sampleRoleBlueprint } from "../../../development/fixtures/roleQuestionnaire";
import { missingRequiredAnswer } from "./requiredAnswer";

const form = {
  blueprint: sampleRoleBlueprint,
  response_id: "role-form",
  row_version: 1,
  is_required: true,
  answers: {},
  files: {},
};

it("resumes an unanswered required form and accepts zero as an answer", () => {
  expect(missingRequiredAnswer(form)?.question_key).toBe("events");
  expect(
    missingRequiredAnswer(form, { events: 0, tasks: [] })?.question_key,
  ).toBe("tasks");
  expect(
    missingRequiredAnswer(form, { events: 0, tasks: ["tasks-0"] }),
  ).toBeUndefined();
});

it("skips untouched optional forms and validates a partially answered one", () => {
  const optional = { ...form, is_required: false };
  expect(missingRequiredAnswer(optional)).toBeUndefined();
  expect(
    missingRequiredAnswer(optional, { briefing: false })?.question_key,
  ).toBe("events");
});

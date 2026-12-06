import { answered, evaluate, type Answers } from "../../admin/forms/rules";
import type { RoleResponse } from "../../reviews/workerRole";

export function missingRequiredAnswer(
  row: RoleResponse,
  answers: Answers = row.answers,
) {
  if (row.is_required === false && !Object.values(answers).some(answered))
    return;
  return evaluate(row.blueprint, answers).visible.find(
    (question) =>
      question.is_required && !answered(answers[question.question_key]),
  );
}

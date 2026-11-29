import {
  newQuestion,
  type Blueprint,
  type Condition,
  type Question,
} from "./model";
import { choice } from "./rules";

export function addFollowUp(
  blueprint: Blueprint,
  parent: Question,
  answer: string | boolean,
) {
  const index = blueprint.questions.findIndex(
    (q) => q.question_key === parent.question_key,
  );
  if (index < 0) return;
  let condition: Condition;
  if (parent.question_type === "boolean" && typeof answer === "boolean") {
    condition = {
      source_key: parent.question_key,
      operator: "equals",
      comparison_value: answer,
    };
  } else if (
    choice(parent.question_type) &&
    parent.options.some((o) => o.option_key === answer) &&
    typeof answer === "string"
  ) {
    condition = {
      source_key: parent.question_key,
      operator: "selected",
      option_key: answer,
      comparison_value: null,
    };
  } else return;
  const group = {
    key: crypto.randomUUID(),
    match_mode: "all" as const,
    conditions: [condition],
  };
  const child = { ...newQuestion(), visibility_group: group.key };
  const questions = [...blueprint.questions];
  questions.splice(index + 1, 0, child);
  return {
    child,
    blueprint: {
      ...blueprint,
      questions,
      groups: [...blueprint.groups, group],
    },
  };
}

// Keep valid conditions and shared groups when a placement, option or trigger disappears.
export function changePlacement(
  blueprint: Blueprint,
  previous: Question,
  next?: Question,
): Blueprint {
  let questions = blueprint.questions.flatMap((q) =>
    q.question_key === previous.question_key ? (next ? [next] : []) : [q],
  );
  if (
    next &&
    previous.visibility_group === next.visibility_group &&
    previous.question_type === next.question_type &&
    previous.options.length === next.options.length &&
    previous.options.every(
      (option, index) => next.options[index].option_key === option.option_key,
    )
  ) {
    return { ...blueprint, questions };
  }
  const eligible = new Set(blueprint.eligibility.map((rule) => rule.group));
  const cleared = new Set<string>();
  const keys = new Set(next?.options.map((option) => option.option_key));
  const groups = blueprint.groups.flatMap((group) => {
    const conditions = group.conditions.flatMap((condition) => {
      if (condition.source_key !== previous.question_key) return [condition];
      if (
        !next ||
        (previous.question_type !== next.question_type &&
          !(choice(previous.question_type) && choice(next.question_type)))
      )
        return [];
      if (condition.option_key && !keys.has(condition.option_key)) return [];
      if (
        choice(next.question_type) &&
        Array.isArray(condition.comparison_value)
      ) {
        const remaining = condition.comparison_value.filter((key) =>
          keys.has(key),
        );
        return remaining.length
          ? [{ ...condition, comparison_value: remaining }]
          : [];
      }
      return [condition];
    });
    if (conditions.length === 0 && group.conditions.length)
      cleared.add(group.key);
    const used =
      !cleared.has(group.key) &&
      questions.some((q) => q.visibility_group === group.key);
    if (!used && !eligible.has(group.key)) return [];
    return [{ ...group, conditions }];
  });
  if (cleared.size)
    questions = questions.map((q) =>
      q.visibility_group && cleared.has(q.visibility_group)
        ? { ...q, visibility_group: null }
        : q,
    );
  return { ...blueprint, questions, groups };
}

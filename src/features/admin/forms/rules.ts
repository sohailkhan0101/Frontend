import type { Blueprint, Condition, Group, Lookups, Question } from "./model";

export const choice = (type: Question["question_type"]) =>
  type === "single_select" || type === "multi_select";
export const numeric = (type: Question["question_type"]) =>
  type === "integer" || type === "decimal";
export const presence = (operator: string) =>
  ["answered", "unanswered", "is_answered", "is_unanswered"].includes(operator);
export const range = (operator: string) =>
  ["between", "in_range", "not_between"].includes(operator);
export const setOperator = (operator: string) =>
  /(?:any|all|none)/.test(operator);
type Answer = string | number | boolean | string[] | null;
export type Answers = Record<string, Answer>;
export function answered(value: unknown) {
  return (
    value != null &&
    (typeof value !== "string" || value.trim() !== "") &&
    (!Array.isArray(value) || value.length > 0)
  );
}
function matches(condition: Condition, answer: Answer | undefined) {
  const { operator, option_key, comparison_value: value } = condition;
  if (!answered(answer))
    return operator === "unanswered" || operator === "is_unanswered";
  if (presence(operator))
    return operator === "answered" || operator === "is_answered";
  if (Array.isArray(answer)) {
    if (operator === "selected") return answer.includes(option_key ?? "");
    if (operator === "not_selected") return !answer.includes(option_key ?? "");
    const options = Array.isArray(value) ? value : [];
    if (options.length && operator.includes("any"))
      return options.some((key) => answer.includes(key));
    if (options.length && operator.includes("all"))
      return options.every((key) => answer.includes(key));
    if (options.length && operator.includes("none"))
      return options.every((key) => !answer.includes(key));
  }
  const comparable =
    typeof answer === "number" || typeof answer === "string"
      ? answer
      : undefined;
  const ordered = (value: unknown) =>
    comparable !== undefined &&
    typeof value === typeof comparable &&
    (typeof value === "number" || typeof value === "string")
      ? value
      : undefined;
  const bound = ordered(value);
  switch (operator) {
    case "equals":
    case "eq":
      return answer === value;
    case "not_equals":
    case "ne":
      return answer !== value;
    case "gt":
    case "greater_than":
      return (
        comparable !== undefined && bound !== undefined && comparable > bound
      );
    case "gte":
    case "greater_than_or_equal":
      return (
        comparable !== undefined && bound !== undefined && comparable >= bound
      );
    case "lt":
    case "less_than":
      return (
        comparable !== undefined && bound !== undefined && comparable < bound
      );
    case "lte":
    case "less_than_or_equal":
      return (
        comparable !== undefined && bound !== undefined && comparable <= bound
      );
    case "between":
    case "in_range":
    case "not_between": {
      const [min, max] = Array.isArray(value) ? value.map(ordered) : [];
      if (comparable === undefined || min === undefined || max === undefined)
        return false;
      const inside = comparable >= min && comparable <= max;
      return operator === "not_between" ? !inside : inside;
    }
    default:
      return false;
  }
}
export function evaluate(blueprint: Blueprint, answers: Answers) {
  const questions = new Map(
    blueprint.questions.map((row) => [row.question_key, row]),
  );
  const groups = new Map(blueprint.groups.map((row) => [row.key, row]));
  const visiting = new Set<string>();
  const visible = new Map<string, boolean>();
  function questionVisible(key: string): boolean {
    if (visible.has(key)) return visible.get(key) ?? false;
    const question = questions.get(key);
    if (!question || visiting.has(key)) return false;
    visiting.add(key);
    const shown =
      !question.visibility_group || groupMatches(question.visibility_group);
    visiting.delete(key);
    visible.set(key, shown);
    return shown;
  }
  function groupMatches(key: string) {
    const group = groups.get(key);
    if (!group?.conditions.length) return false;
    const check = (condition: Condition) =>
      questionVisible(condition.source_key) &&
      matches(condition, answers[condition.source_key]);
    return group.match_mode === "all"
      ? group.conditions.every(check)
      : group.conditions.some(check);
  }
  return {
    visible: blueprint.questions.filter((question) =>
      questionVisible(question.question_key),
    ),
    feedback: blueprint.eligibility.filter((rule) => !groupMatches(rule.group)),
  };
}

export type RuleIssue = {
  group?: Group;
  question?: Question;
  reason: "source" | "operator" | "value" | "cycle" | "target" | "feedback";
};
export function ruleIssues(
  blueprint: Blueprint,
  lookups: Lookups,
): RuleIssue[] {
  const { questions, groups, eligibility } = blueprint;
  const sources = new Map(questions.map((q) => [q.question_key, q]));
  const dependencies = new Map(
    groups.map((group) => [
      group.key,
      group.conditions.map((condition) => condition.source_key),
    ]),
  );
  const visiting = new Set<string>();
  const cycleState = new Map<string, boolean>();
  function circular(key: string): boolean {
    if (visiting.has(key)) return true;
    const known = cycleState.get(key);
    if (known !== undefined) return known;
    const group = sources.get(key)?.visibility_group;
    visiting.add(key);
    const found = !!group && (dependencies.get(group)?.some(circular) ?? false);
    visiting.delete(key);
    cycleState.set(key, found);
    return found;
  }
  const issues: RuleIssue[] = [];
  for (const group of groups) {
    if (!group.conditions.length) issues.push({ group, reason: "source" });
    if (
      !questions.some((question) => question.visibility_group === group.key) &&
      !eligibility.some((rule) => rule.group === group.key)
    )
      issues.push({ group, reason: "target" });
    for (const condition of group.conditions) {
      const question = sources.get(condition.source_key);
      if (!question) {
        issues.push({ group, reason: "source" });
        continue;
      }
      const allowed = lookups.answer_formats.find(
        (format) => format.code === question.question_type,
      )?.operators;
      if (!allowed?.includes(condition.operator)) {
        issues.push({ group, question, reason: "operator" });
        continue;
      }
      if (presence(condition.operator)) continue;
      const value = condition.comparison_value;
      const optionKeys = new Set(
        question.options.map((option) => option.option_key),
      );
      const valid = choice(question.question_type)
        ? setOperator(condition.operator)
          ? Array.isArray(value) &&
            value.length > 0 &&
            value.every((item) => optionKeys.has(item))
          : optionKeys.has(condition.option_key ?? "")
        : range(condition.operator)
          ? Array.isArray(value) &&
            value.length === 2 &&
            value.every((item) => answered(item)) &&
            value[0] <= value[1]
          : answered(value);
      if (!valid) issues.push({ group, question, reason: "value" });
    }
  }
  for (const question of questions.filter((row) => row.visibility_group)) {
    if (!dependencies.has(question.visibility_group ?? ""))
      issues.push({ question, reason: "target" });
    else if (circular(question.question_key))
      issues.push({ question, reason: "cycle" });
  }
  for (const rule of eligibility) {
    if (
      !dependencies.has(rule.group) ||
      !rule.failure_message_en.trim() ||
      !rule.failure_message_ar.trim()
    )
      issues.push({
        group: groups.find((group) => group.key === rule.group),
        reason: "feedback",
      });
  }
  return issues;
}

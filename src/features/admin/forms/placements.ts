import {
  newQuestion,
  type Blueprint,
  type Lookups,
  type Condition,
  type Question,
} from "./model";
import { choice } from "./rules";

export function supportsFollowUps(question: Question, lookups: Lookups) {
  return !!lookups.answer_formats.find((f) => f.code === question.question_type)
    ?.operators.length;
}

export type OutlineRow = {
  question: Question;
  number: string;
  depth: number;
  siblings: Question[];
  index: number;
};

export function questionOutline(blueprint: Blueprint): OutlineRow[] {
  const groups = new Map(blueprint.groups.map((group) => [group.key, group]));
  const keys = new Set(blueprint.questions.map((q) => q.question_key));
  const children = new Map<string | undefined, Question[]>();
  for (const q of blueprint.questions) {
    // A compound rule has one display parent. All its conditions still determine visibility.
    const parent = groups
      .get(q.visibility_group ?? "")
      ?.conditions.find(
        (c) => c.source_key !== q.question_key && keys.has(c.source_key),
      )?.source_key;
    const siblings = children.get(parent) ?? [];
    siblings.push(q);
    children.set(parent, siblings);
  }
  const rows: OutlineRow[] = [];
  const seen = new Set<string>();
  function visit(siblings: Question[], prefix: string, depth: number) {
    siblings.forEach((question, index) => {
      if (seen.has(question.question_key)) return;
      seen.add(question.question_key);
      const number = prefix + (index + 1);
      rows.push({ question, number, depth, siblings, index });
      visit(children.get(question.question_key) ?? [], number + ".", depth + 1);
    });
  }
  const roots = [...(children.get(undefined) ?? [])];
  visit(roots, "", 0);
  // Keep cyclic or partially edited rules reachable for correction.
  for (const q of blueprint.questions) {
    if (!seen.has(q.question_key)) {
      roots.push(q);
      visit(roots, "", 0);
    }
  }
  return rows;
}

export function orderedBlueprint(blueprint: Blueprint): Blueprint {
  return {
    ...blueprint,
    questions: questionOutline(blueprint).map((row) => row.question),
  };
}

export function moveSibling(
  blueprint: Blueprint,
  row: OutlineRow,
  offset: number,
) {
  const other = row.siblings[row.index + offset];
  if (!other) return blueprint;
  const questions = blueprint.questions.map((q) =>
    q === other ? row.question : q === row.question ? other : q,
  );
  return orderedBlueprint({ ...blueprint, questions });
}

export function updateTrigger(
  blueprint: Blueprint,
  question: Question,
  group: Blueprint["groups"][number],
): Blueprint {
  const shared =
    blueprint.questions.some(
      (q) =>
        q.question_key !== question.question_key &&
        q.visibility_group === group.key,
    ) || blueprint.eligibility.some((rule) => rule.group === group.key);
  if (!shared)
    return {
      ...blueprint,
      groups: blueprint.groups.map((g) => (g.key === group.key ? group : g)),
    };
  const key = crypto.randomUUID();
  return {
    ...blueprint,
    groups: [...blueprint.groups, { ...group, key }],
    questions: blueprint.questions.map((q) =>
      q.question_key === question.question_key
        ? { ...q, visibility_group: key }
        : q,
    ),
  };
}

export function addFollowUp(
  blueprint: Blueprint,
  parent: Question,
  answer: string | boolean | null,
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
  } else if (answer === null) {
    condition = { source_key: parent.question_key, operator: "answered" };
  } else return;
  const group = {
    key: crypto.randomUUID(),
    match_mode: "all" as const,
    conditions: [condition],
  };
  const child = { ...newQuestion(), visibility_group: group.key };
  return {
    child,
    blueprint: orderedBlueprint({
      ...blueprint,
      questions: [...blueprint.questions, child],
      groups: [...blueprint.groups, group],
    }),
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
    if (conditions.length === 0 && group.conditions.length) {
      cleared.add(group.key);
      return [];
    }
    const used = questions.some((q) => q.visibility_group === group.key);
    if (!used && !eligible.has(group.key)) return [];
    return [{ ...group, conditions }];
  });
  if (cleared.size)
    questions = questions.map((q) =>
      q.visibility_group && cleared.has(q.visibility_group)
        ? { ...q, visibility_group: null }
        : q,
    );
  return {
    ...blueprint,
    questions,
    groups,
    eligibility: blueprint.eligibility.filter(
      (rule) => !cleared.has(rule.group),
    ),
  };
}

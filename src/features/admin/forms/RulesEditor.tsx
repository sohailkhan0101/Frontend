import { Button } from "../../../components/ui/primitives";
import { Dropdown, useFormsText } from "./fields";
import type { Condition, Group, Lookups, Question } from "./model";
import { choice } from "./rules";

export const questionLabel = (
  question: Question,
  t: ReturnType<typeof useFormsText>,
) =>
  t(
    question.text_en || question.text_ar || "Untitled question",
    question.text_ar || question.text_en || "سؤال بلا عنوان",
  );

export function ConditionGroupFields({
  group,
  questions,
  lookups,
  onChange,
}: {
  group: Group;
  questions: Question[];
  lookups: Lookups;
  onChange: (group: Group) => void;
}) {
  const t = useFormsText();
  return (
    <div className="forms-stack">
      <Dropdown
        label={t("Match", "المطابقة")}
        value={group.match_mode}
        onChange={(match_mode) => {
          if (match_mode === "all" || match_mode === "any")
            onChange({ ...group, match_mode });
        }}
        items={lookups.match_modes.map((item) => ({
          value: item.code,
          label: t(item.name_en, item.name_ar),
        }))}
      />
      {group.conditions.map((condition, index) => (
        <div key={index} className="forms-card forms-stack">
          <ConditionFields
            condition={condition}
            questions={questions}
            lookups={lookups}
            onChange={(next) =>
              onChange({
                ...group,
                conditions: group.conditions.map((item, current) =>
                  current === index ? next : item,
                ),
              })
            }
          />
          <div>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                onChange({
                  ...group,
                  conditions: group.conditions.filter(
                    (_, current) => current !== index,
                  ),
                })
              }
            >
              {t("Remove condition", "إزالة الشرط")}
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            onChange({
              ...group,
              conditions: [
                ...group.conditions,
                { source_key: "", operator: "", comparison_value: null },
              ],
            })
          }
        >
          {t("Add condition", "إضافة شرط")}
        </Button>
      </div>
    </div>
  );
}
function ConditionFields({
  condition,
  questions,
  lookups,
  onChange,
}: {
  condition: Condition;
  questions: Question[];
  lookups: Lookups;
  onChange: (next: Condition) => void;
}) {
  const t = useFormsText();
  const question = questions.find(
    (item) => item.question_key === condition.source_key,
  );
  const supported =
    lookups.answer_formats.find((item) => item.code === question?.question_type)
      ?.operators ?? [];
  const triggerOperator = (source?: Question) =>
    source?.question_type === "boolean"
      ? (lookups.answer_formats
          .find((format) => format.code === "boolean")
          ?.operators.find((op) => op === "equals" || op === "eq") ?? "equals")
      : "selected";
  const allowed = supported.filter((op) => op === triggerOperator(question));
  const updateValue = (comparison_value: unknown) =>
    onChange({ ...condition, comparison_value });
  const value = condition.comparison_value;
  return (
    <>
      <div className="forms-grid">
        <Dropdown
          label={t("Source question", "السؤال المصدر")}
          empty={t("Choose a question", "اختر سؤالًا")}
          value={condition.source_key}
          onChange={(source_key) =>
            onChange({
              source_key,
              operator: triggerOperator(
                questions.find((q) => q.question_key === source_key),
              ),
              comparison_value: null,
            })
          }
          items={questions
            .filter(
              (q) => choice(q.question_type) || q.question_type === "boolean",
            )
            .map((item) => ({
              value: item.question_key,
              label: questionLabel(item, t),
            }))}
        />
        {!allowed.includes(condition.operator) && (
          <Dropdown
            label={t("Operator", "عامل المقارنة")}
            empty={t("Choose an operator", "اختر عاملًا")}
            value={
              allowed.includes(condition.operator) ? condition.operator : ""
            }
            disabled={!question}
            onChange={(operator) =>
              onChange({
                ...condition,
                operator,
                option_key: null,
                comparison_value: null,
              })
            }
            items={lookups.operators
              .filter((item) => allowed.includes(item.code))
              .map((item) => ({
                value: item.code,
                label: t(item.name_en, item.name_ar),
              }))}
          />
        )}
      </div>
      {question &&
        allowed.includes(condition.operator) &&
        (choice(question.question_type) ? (
          <Dropdown
            label={t("Choice", "الخيار")}
            empty={t("Choose a value", "اختر قيمة")}
            value={condition.option_key ?? ""}
            items={question.options.map((option) => ({
              value: option.option_key,
              label: t(option.label_en, option.label_ar),
            }))}
            onChange={(option_key) =>
              onChange({ ...condition, option_key: option_key || null })
            }
          />
        ) : (
          <Dropdown
            label={t("Answer", "الإجابة")}
            empty={t("Choose an answer", "اختر إجابة")}
            items={[
              { value: "yes", label: t("Yes", "نعم") },
              { value: "no", label: t("No", "لا") },
            ]}
            value={typeof value === "boolean" ? (value ? "yes" : "no") : ""}
            onChange={(answer) => updateValue(answer ? answer === "yes" : null)}
          />
        ))}
    </>
  );
}

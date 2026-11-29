import { Button } from "../../../components/ui/primitives";
import { Bilingual, Check, Dropdown, Text, useFormsText } from "./fields";
import type { Blueprint, Condition, Group, Lookups, Question } from "./model";
import { choice, numeric, presence, range, setOperator } from "./rules";

export const questionLabel = (
  question: Question,
  t: ReturnType<typeof useFormsText>,
) =>
  t(
    question.text_en || question.text_ar || "Untitled question",
    question.text_ar || question.text_en || "سؤال بلا عنوان",
  );

export function RulesEditor({
  blueprint,
  lookups,
  onChange,
}: {
  blueprint: Blueprint;
  lookups: Lookups;
  onChange: (value: Blueprint) => void;
}) {
  const t = useFormsText();
  const { groups, questions, eligibility } = blueprint;
  function add(isEligibility: boolean) {
    const key = crypto.randomUUID();
    onChange({
      ...blueprint,
      groups: [...groups, { key, match_mode: "all", conditions: [] }],
      eligibility: isEligibility
        ? [
            ...eligibility,
            {
              group: key,
              is_strict: false,
              failure_message_en: "",
              failure_message_ar: "",
            },
          ]
        : eligibility,
    });
  }
  function remove(key: string) {
    onChange({
      ...blueprint,
      groups: groups.filter((group) => group.key !== key),
      questions: questions.map((question) =>
        question.visibility_group === key
          ? { ...question, visibility_group: null }
          : question,
      ),
      eligibility: eligibility.filter((rule) => rule.group !== key),
    });
  }
  function update(group: Group) {
    onChange({
      ...blueprint,
      groups: groups.map((entry) => (entry.key === group.key ? group : entry)),
    });
  }
  return (
    <section className="forms-stack">
      <div className="forms-between">
        <h2>
          {t("Follow-up rules and eligibility", "قواعد المتابعة والأهلية")}
        </h2>
        <div className="forms-inline">
          <Button
            type="button"
            variant="secondary"
            disabled={!questions.length}
            onClick={() => add(false)}
          >
            {t("Add follow-up rule", "إضافة قاعدة متابعة")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!questions.length}
            onClick={() => add(true)}
          >
            {t("Add eligibility rule", "إضافة قاعدة أهلية")}
          </Button>
        </div>
      </div>
      {groups.map((group) => {
        const rule = eligibility.find((item) => item.group === group.key);
        function updateRule(values: Partial<NonNullable<typeof rule>>) {
          onChange({
            ...blueprint,
            eligibility: eligibility.map((item) =>
              item.group === group.key ? { ...item, ...values } : item,
            ),
          });
        }
        return (
          <section className="forms-card forms-stack" key={group.key}>
            <div className="forms-between">
              <h3>
                {rule
                  ? t("Eligibility rule", "قاعدة أهلية")
                  : t("Follow-up rule", "قاعدة متابعة")}
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => remove(group.key)}
              >
                {t("Remove rule", "إزالة القاعدة")}
              </Button>
            </div>
            <Dropdown
              label={t("Match", "المطابقة")}
              value={group.match_mode}
              onChange={(match_mode) => {
                if (match_mode === "all" || match_mode === "any")
                  update({ ...group, match_mode });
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
                    update({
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
                      update({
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
                  update({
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
            {rule ? (
              <>
                <Dropdown
                  label={t("Eligibility mode", "نوع الأهلية")}
                  value={
                    lookups.eligibility_modes.find(
                      (item) =>
                        (item.code === "strict" || item.code === "required") ===
                        rule.is_strict,
                    )?.code ?? ""
                  }
                  items={lookups.eligibility_modes.map((item) => ({
                    value: item.code,
                    label: t(item.name_en, item.name_ar),
                  }))}
                  onChange={(value) =>
                    value &&
                    updateRule({
                      is_strict: value === "strict" || value === "required",
                    })
                  }
                />
                <Bilingual
                  label={[
                    "Message when conditions are unmet",
                    "رسالة عدم استيفاء الشروط",
                  ]}
                  en={rule.failure_message_en}
                  ar={rule.failure_message_ar}
                  onEn={(failure_message_en) =>
                    updateRule({ failure_message_en })
                  }
                  onAr={(failure_message_ar) =>
                    updateRule({ failure_message_ar })
                  }
                />
              </>
            ) : (
              <fieldset className="forms-stack">
                <legend>
                  {t("Questions to reveal", "الأسئلة التي ستظهر")}
                </legend>
                {questions.map((question) => (
                  <Check
                    key={question.question_key}
                    label={questionLabel(question, t)}
                    checked={question.visibility_group === group.key}
                    disabled={
                      !!question.visibility_group &&
                      question.visibility_group !== group.key
                    }
                    onChange={(checked) =>
                      onChange({
                        ...blueprint,
                        questions: questions.map((item) =>
                          item.question_key === question.question_key
                            ? {
                                ...item,
                                visibility_group: checked ? group.key : null,
                              }
                            : item,
                        ),
                      })
                    }
                  />
                ))}
              </fieldset>
            )}
          </section>
        );
      })}
    </section>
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
  const allowed =
    lookups.answer_formats.find((item) => item.code === question?.question_type)
      ?.operators ?? [];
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
            onChange({ source_key, operator: "", comparison_value: null })
          }
          items={questions.map((item) => ({
            value: item.question_key,
            label: questionLabel(item, t),
          }))}
        />
        <Dropdown
          label={t("Operator", "عامل المقارنة")}
          empty={t("Choose an operator", "اختر عاملًا")}
          value={allowed.includes(condition.operator) ? condition.operator : ""}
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
      </div>
      {question &&
        allowed.includes(condition.operator) &&
        !presence(condition.operator) &&
        (choice(question.question_type) ? (
          setOperator(condition.operator) ? (
            <fieldset className="forms-stack">
              <legend>
                {t("Compare with these choices", "المقارنة مع هذه الخيارات")}
              </legend>
              {question.options.map((option) => {
                const values = Array.isArray(value) ? value : [];
                return (
                  <Check
                    key={option.option_key}
                    label={t(option.label_en, option.label_ar)}
                    checked={values.includes(option.option_key)}
                    onChange={(checked) =>
                      updateValue(
                        checked
                          ? [...values, option.option_key]
                          : values.filter((key) => key !== option.option_key),
                      )
                    }
                  />
                );
              })}
            </fieldset>
          ) : (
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
          )
        ) : question.question_type === "boolean" ? (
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
        ) : (
          <div className="forms-grid">
            {(range(condition.operator) ? [0, 1] : [0]).map((index) => {
              const isRange = range(condition.operator);
              const rangeValues = Array.isArray(value) ? value : [null, null];
              const shown = isRange ? rangeValues[index] : value;
              return (
                <Text
                  key={index}
                  label={
                    isRange
                      ? index
                        ? t("Upper bound", "الحد الأعلى")
                        : t("Lower bound", "الحد الأدنى")
                      : t("Comparison value", "قيمة المقارنة")
                  }
                  type={
                    numeric(question.question_type)
                      ? "number"
                      : question.question_type === "date"
                        ? "date"
                        : "text"
                  }
                  step={question.question_type === "decimal" ? "any" : 1}
                  value={
                    typeof shown === "number" || typeof shown === "string"
                      ? shown
                      : ""
                  }
                  onChange={(input) => {
                    const next = !input
                      ? null
                      : numeric(question.question_type)
                        ? Number(input)
                        : input;
                    updateValue(
                      isRange
                        ? rangeValues.map((item, current) =>
                            current === index ? next : item,
                          )
                        : next,
                    );
                  }}
                />
              );
            })}
          </div>
        ))}
    </>
  );
}

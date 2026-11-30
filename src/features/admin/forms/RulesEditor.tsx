import { Button } from "../../../components/ui/primitives";
import { Bilingual, Check, Text, Dropdown, useFormsText } from "./fields";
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
  const value = condition.comparison_value;
  const updateValue = (comparison_value: unknown) =>
    onChange({ ...condition, comparison_value });
  function scalarInput(
    label: string,
    current: unknown,
    update: (v: unknown) => void,
  ) {
    const number = question && numeric(question.question_type);
    return (
      <Text
        label={label}
        type={
          number
            ? "number"
            : question?.question_type === "date"
              ? "date"
              : "text"
        }
        step={question?.question_type === "decimal" ? "any" : undefined}
        value={
          typeof current === "number" || typeof current === "string"
            ? current
            : ""
        }
        onChange={(v) => update(v === "" ? null : number ? Number(v) : v)}
      />
    );
  }
  return (
    <div className="forms-stack">
      <div className="forms-grid">
        <Dropdown
          label={t("Source question", "السؤال المصدر")}
          empty={t("Choose a question", "اختر سؤالًا")}
          value={condition.source_key}
          items={questions.map((q) => ({
            value: q.question_key,
            label: questionLabel(q, t),
          }))}
          onChange={(source_key) =>
            onChange({ source_key, operator: "", comparison_value: null })
          }
        />
        <Dropdown
          label={t("Comparison", "المقارنة")}
          empty={t("Choose a comparison", "اختر المقارنة")}
          disabled={!question}
          value={condition.operator}
          items={lookups.operators
            .filter((o) => supported.includes(o.code))
            .map((o) => ({ value: o.code, label: t(o.name_en, o.name_ar) }))}
          onChange={(operator) =>
            onChange({
              source_key: condition.source_key,
              operator,
              comparison_value: null,
            })
          }
        />
      </div>
      {question &&
        supported.includes(condition.operator) &&
        !presence(condition.operator) &&
        (choice(question.question_type) ? (
          setOperator(condition.operator) ? (
            question.options.map((o) => {
              const keys: unknown[] = Array.isArray(value) ? value : [];
              return (
                <Check
                  key={o.option_key}
                  label={t(o.label_en, o.label_ar)}
                  checked={keys.includes(o.option_key)}
                  onChange={(checked) =>
                    updateValue(
                      checked
                        ? [...keys, o.option_key]
                        : keys.filter((k) => k !== o.option_key),
                    )
                  }
                />
              );
            })
          ) : (
            <Dropdown
              label={t("Choice", "الخيار")}
              empty={t("Choose a value", "اختر قيمة")}
              value={condition.option_key ?? ""}
              items={question.options.map((o) => ({
                value: o.option_key,
                label: t(o.label_en, o.label_ar),
              }))}
              onChange={(option_key) => onChange({ ...condition, option_key })}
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
            onChange={(v) => updateValue(v ? v === "yes" : null)}
          />
        ) : range(condition.operator) ? (
          <div className="forms-grid">
            {[t("From", "من"), t("To", "إلى")].map((label, i) => (
              <div key={label}>
                {scalarInput(
                  label,
                  Array.isArray(value) ? value[i] : null,
                  (v) => {
                    const pair = Array.isArray(value)
                      ? [...value]
                      : [null, null];
                    pair[i] = v;
                    updateValue(pair);
                  },
                )}
              </div>
            ))}
          </div>
        ) : (
          scalarInput(t("Value", "القيمة"), value, updateValue)
        ))}
    </div>
  );
}

export function EligibilityEditor({
  blueprint,
  lookups,
  onChange,
}: {
  blueprint: Blueprint;
  lookups: Lookups;
  onChange: (next: Blueprint) => void;
}) {
  const t = useFormsText();
  const { eligibility, groups, questions } = blueprint;
  return (
    <section className="forms-card forms-stack">
      <div className="forms-between">
        <h2>{t("Eligibility rules", "قواعد الأهلية")}</h2>
        <Button
          type="button"
          variant="secondary"
          disabled={!questions.length}
          onClick={() => {
            const key = crypto.randomUUID();
            onChange({
              ...blueprint,
              groups: [
                ...groups,
                {
                  key,
                  match_mode: "all",
                  conditions: [{ source_key: "", operator: "" }],
                },
              ],
              eligibility: [
                ...eligibility,
                {
                  group: key,
                  is_strict: false,
                  failure_message_en: "",
                  failure_message_ar: "",
                },
              ],
            });
          }}
        >
          {t("Add rule", "إضافة قاعدة")}
        </Button>
      </div>
      {eligibility.map((rule, i) => {
        const group = groups.find((g) => g.key === rule.group);
        const shared =
          questions.some((q) => q.visibility_group === rule.group) ||
          eligibility.some((r, j) => i !== j && r.group === rule.group);
        const update = (patch: Partial<typeof rule>) =>
          eligibility.map((r, j) => (j === i ? { ...r, ...patch } : r));
        return (
          <fieldset className="forms-card forms-stack" key={i}>
            <legend>
              {t("Rule", "القاعدة")} {i + 1}
            </legend>
            <Dropdown
              label={t("Eligibility mode", "نوع الأهلية")}
              value={rule.is_strict ? "strict" : "preference"}
              items={lookups.eligibility_modes.map((o) => ({
                value: o.code,
                label: t(o.name_en, o.name_ar),
              }))}
              onChange={(mode) =>
                onChange({
                  ...blueprint,
                  eligibility: update({ is_strict: mode === "strict" }),
                })
              }
            />
            {group && (
              <ConditionGroupFields
                group={group}
                questions={questions}
                lookups={lookups}
                onChange={(next) => {
                  if (shared) {
                    const key = crypto.randomUUID();
                    onChange({
                      ...blueprint,
                      groups: [...groups, { ...next, key }],
                      eligibility: update({ group: key }),
                    });
                  } else
                    onChange({
                      ...blueprint,
                      groups: groups.map((g) => (g === group ? next : g)),
                    });
                }}
              />
            )}
            <Bilingual
              label={[
                "Message when the rule is unmet",
                "رسالة عند عدم تحقق القاعدة",
              ]}
              en={rule.failure_message_en}
              ar={rule.failure_message_ar}
              required
              onEn={(failure_message_en) =>
                onChange({
                  ...blueprint,
                  eligibility: update({ failure_message_en }),
                })
              }
              onAr={(failure_message_ar) =>
                onChange({
                  ...blueprint,
                  eligibility: update({ failure_message_ar }),
                })
              }
            />
            <div>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  onChange({
                    ...blueprint,
                    eligibility: eligibility.filter((_, j) => j !== i),
                    groups: shared ? groups : groups.filter((g) => g !== group),
                  })
                }
              >
                {t("Remove rule", "إزالة القاعدة")}
              </Button>
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}

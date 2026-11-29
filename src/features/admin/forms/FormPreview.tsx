import { useId, useState } from "react";
import { Button } from "../../../components/ui/primitives";
import { Check, Dropdown, Text, useFormsText } from "./fields";
import type { Blueprint, Question } from "./model";
import { evaluate, numeric, type Answers } from "./rules";

export function FormPreviewScreen({
  blueprint,
  sampleAnswers,
  onBack,
}: {
  blueprint: Blueprint;
  sampleAnswers?: Answers;
  onBack: () => void;
}) {
  const t = useFormsText();
  return (
    <section className="forms-workspace forms-preview-screen forms-stack">
      <div className="forms-between">
        <h1>{t("Form preview", "معاينة النموذج")}</h1>
        <Button type="button" variant="secondary" onClick={onBack}>
          {t("Back to form", "العودة إلى النموذج")}
        </Button>
      </div>
      <FormPreview blueprint={blueprint} sampleAnswers={sampleAnswers} />
    </section>
  );
}

export function QuestionPreview({ question }: { question: Question }) {
  const t = useFormsText();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="forms-stack">
      <div>
        <Button
          type="button"
          variant="secondary"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {t("Worker Preview", "معاينة العامل")}
        </Button>
      </div>
      <div id={id} hidden={!open}>
        {open && (
          <FormPreview
            blueprint={{
              questions: [{ ...question, visibility_group: null }],
              groups: [],
              eligibility: [],
            }}
          />
        )}
      </div>
    </section>
  );
}

export function FormPreview({
  blueprint,
  sampleAnswers,
}: {
  blueprint: Blueprint;
  sampleAnswers?: Answers;
}) {
  const t = useFormsText();
  const [locale, setLocale] = useState<"en" | "ar">(
    t("en", "ar") as "en" | "ar",
  );
  const [answers, setAnswers] = useState<Answers>({});
  const ar = locale === "ar";
  const label = (
    en: string | null | undefined,
    arabic: string | null | undefined,
  ) => (ar ? arabic : en) || (ar ? en : arabic) || "";
  const { visible, feedback } = evaluate(blueprint, answers);
  function setAnswer(key: string, answer: Answers[string]) {
    const next = { ...answers, [key]: answer };
    const shown = new Set(
      evaluate(blueprint, next).visible.map(
        (question) => question.question_key,
      ),
    );
    setAnswers(
      Object.fromEntries(
        Object.entries(next).filter(([key]) => shown.has(key)),
      ),
    );
  }
  return (
    <section
      className="forms-card forms-stack"
      aria-label={t("Worker preview", "معاينة العامل")}
    >
      <div className="forms-between">
        <h2>{t("Worker preview", "معاينة العامل")}</h2>
        <div className="forms-inline">
          <Button
            type="button"
            variant="secondary"
            aria-pressed={!ar}
            onClick={() => setLocale("en")}
          >
            English
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-pressed={ar}
            onClick={() => setLocale("ar")}
          >
            العربية
          </Button>
          {sampleAnswers && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAnswers(structuredClone(sampleAnswers))}
            >
              {t("Fill sample answers", "تعبئة إجابات تجريبية")}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={() => setAnswers({})}>
            {t("Reset answers", "مسح الإجابات")}
          </Button>
        </div>
      </div>
      <div className="forms-stack" dir={ar ? "rtl" : "ltr"} lang={locale}>
        {label(blueprint.title_en, blueprint.title_ar) && (
          <h3>{label(blueprint.title_en, blueprint.title_ar)}</h3>
        )}
        {label(blueprint.instructions_en, blueprint.instructions_ar) && (
          <p>{label(blueprint.instructions_en, blueprint.instructions_ar)}</p>
        )}
        {visible.map((question, index) => {
          const heading = label(
            question.section_title_en,
            question.section_title_ar,
          );
          const previous = visible[index - 1];
          const previousHeading =
            previous &&
            label(previous.section_title_en, previous.section_title_ar);
          return (
            <section key={question.question_key} className="forms-stack">
              {heading && heading !== previousHeading && <h3>{heading}</h3>}
              <AnswerField
                question={question}
                answer={answers[question.question_key]}
                label={label}
                ar={ar}
                onChange={(value) => setAnswer(question.question_key, value)}
              />
            </section>
          );
        })}
        {!visible.length && (
          <p>{ar ? "لا توجد أسئلة ظاهرة." : "No visible questions."}</p>
        )}
        {feedback.map((rule) => (
          <p
            className={rule.is_strict ? "forms-error" : "forms-message"}
            key={rule.group}
          >
            {label(rule.failure_message_en, rule.failure_message_ar)}
          </p>
        ))}
      </div>
    </section>
  );
}
export function AnswerField({
  question,
  answer,
  label,
  ar,
  onChange,
}: {
  question: Question;
  answer: Answers[string] | undefined;
  ar: boolean;
  label: (en?: string | null, ar?: string | null) => string;
  onChange: (value: Answers[string]) => void;
}) {
  const title =
    label(question.text_en, question.text_ar) ||
    (ar ? "سؤال بلا عنوان" : "Untitled question");
  const marker = question.is_required ? title + " *" : title;
  const help = label(question.help_en, question.help_ar);
  const multiple = Array.isArray(answer) ? answer : [];
  let field;
  switch (question.question_type) {
    case "single_select":
      field = (
        <Dropdown
          label={marker}
          empty={ar ? "اختر إجابة" : "Choose an answer"}
          value={multiple[0] ?? ""}
          items={question.options.map((option) => ({
            value: option.option_key,
            label: label(option.label_en, option.label_ar),
          }))}
          onChange={(value) => onChange(value ? [value] : [])}
        />
      );
      break;
    case "multi_select":
      field = (
        <fieldset className="forms-stack">
          <legend>{marker}</legend>
          {question.options.map((option) => (
            <Check
              key={option.option_key}
              label={label(option.label_en, option.label_ar)}
              checked={multiple.includes(option.option_key)}
              onChange={(checked) =>
                onChange(
                  checked
                    ? [...multiple, option.option_key]
                    : multiple.filter((key) => key !== option.option_key),
                )
              }
            />
          ))}
        </fieldset>
      );
      break;
    case "boolean":
      field = (
        <Dropdown
          label={marker}
          empty={ar ? "اختر إجابة" : "Choose an answer"}
          value={typeof answer === "boolean" ? (answer ? "yes" : "no") : ""}
          items={[
            { value: "yes", label: ar ? "نعم" : "Yes" },
            { value: "no", label: ar ? "لا" : "No" },
          ]}
          onChange={(value) => onChange(value ? value === "yes" : null)}
        />
      );
      break;
    case "file":
      field = (
        <label className="forms-field">
          {marker}
          <input
            type="file"
            multiple={question.validation_rules.max_items !== 1}
            onChange={(event) =>
              onChange(
                Array.from(event.target.files ?? [], (file) => file.name),
              )
            }
          />
        </label>
      );
      break;
    default:
      field = (
        <Text
          label={marker}
          value={
            typeof answer === "string" || typeof answer === "number"
              ? answer
              : ""
          }
          type={
            numeric(question.question_type)
              ? "number"
              : question.question_type === "date"
                ? "date"
                : "text"
          }
          step={question.question_type === "decimal" ? "any" : 1}
          multiline={question.question_type === "paragraph"}
          onChange={(value) =>
            onChange(
              numeric(question.question_type)
                ? value === ""
                  ? null
                  : Number(value)
                : value,
            )
          }
        />
      );
  }
  return (
    <>
      {field}
      {help && <p>{help}</p>}
    </>
  );
}

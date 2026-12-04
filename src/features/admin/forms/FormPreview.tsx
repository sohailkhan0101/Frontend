import type { ReactNode } from "react";
import { useId, useState } from "react";
import { Button } from "../../../components/ui/primitives";
import { Check, Dropdown, Text, useFormsText } from "./fields";
import { questionOutline, type OutlineRow } from "./placements";
import { FollowUp } from "./FollowUp";
import type { Blueprint, Lookups, Question } from "./model";
import { evaluate, numeric, type Answers } from "./rules";

export function FormPreviewScreen({
  blueprint,
  lookups,
  sampleAnswers,
  onBack,
}: {
  blueprint: Blueprint;
  lookups: Lookups;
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
      <FormPreview
        blueprint={blueprint}
        lookups={lookups}
        sampleAnswers={sampleAnswers}
      />
    </section>
  );
}

export function useQuestionPreview(question: Question) {
  const t = useFormsText();
  const [open, setOpen] = useState(false);
  const id = useId();
  return {
    toggle: (
      <Button
        type="button"
        variant="secondary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {t("Worker Preview", "معاينة العامل")}
      </Button>
    ),
    panel: (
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
    ),
  };
}

export function QuestionPreview({ question }: { question: Question }) {
  const { toggle, panel } = useQuestionPreview(question);
  return (
    <section className="forms-stack">
      <div>{toggle}</div>
      {panel}
    </section>
  );
}

export function FormPreview({
  blueprint,
  lookups,
  sampleAnswers,
}: {
  blueprint: Blueprint;
  lookups?: Lookups;
  sampleAnswers?: Answers;
}) {
  const t = useFormsText();
  const [locale, setLocale] = useState<"en" | "ar">(
    t("en", "ar") as "en" | "ar",
  );
  const [answers, setAnswers] = useState<Answers>({});
  const ar = locale === "ar";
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
      className="forms-card forms-preview-sheet"
      aria-label={t("Worker preview", "معاينة العامل")}
    >
      <div className="forms-preview-tools">
        <div
          className="forms-preview-language"
          role="group"
          aria-label={t("Preview language", "لغة المعاينة")}
        >
          <button
            type="button"
            aria-pressed={!ar}
            onClick={() => setLocale("en")}
          >
            English
          </button>
          <button
            type="button"
            aria-pressed={ar}
            onClick={() => setLocale("ar")}
          >
            العربية
          </button>
        </div>
        <div className="forms-inline">
          {sampleAnswers && (
            <button
              className="forms-link"
              type="button"
              onClick={() => setAnswers(structuredClone(sampleAnswers))}
            >
              {t("Fill sample answers", "تعبئة إجابات تجريبية")}
            </button>
          )}
          {!!Object.keys(answers).length && (
            <button
              className="forms-link"
              type="button"
              onClick={() => setAnswers({})}
            >
              {t("Reset answers", "مسح الإجابات")}
            </button>
          )}
        </div>
      </div>
      <QuestionSheet
        {...{ blueprint, answers, locale, lookups }}
        onChange={setAnswer}
      />
    </section>
  );
}
export function QuestionSheet({
  blueprint,
  answers,
  locale,
  onChange,
  lookups,
  renderFile,
  invalid,
}: {
  blueprint: Blueprint;
  answers: Answers;
  locale: "en" | "ar";
  onChange: (key: string, value: Answers[string]) => void;
  lookups?: Lookups;
  renderFile?: (question: Question) => ReactNode;
  invalid?: string;
}) {
  const ar = locale === "ar";
  const label = (
    en: string | null | undefined,
    arabic: string | null | undefined,
  ) => (ar ? arabic : en) || (ar ? en : arabic) || "";
  const { visible, feedback } = evaluate(blueprint, answers);
  const shownKeys = new Set(visible.map((q) => q.question_key));
  const sections: { heading: string; rows: OutlineRow[] }[] = [];
  for (const row of questionOutline(blueprint)) {
    const question = row.question;
    if (!shownKeys.has(question.question_key)) continue;
    const heading = label(question.section_title_en, question.section_title_ar);
    const previous = sections.at(-1);
    if (previous?.heading === heading) previous.rows.push(row);
    else sections.push({ heading, rows: [row] });
  }
  const title = label(blueprint.title_en, blueprint.title_ar);
  const instructions = label(
    blueprint.instructions_en,
    blueprint.instructions_ar,
  );

  return (
    <div className="forms-preview-body" dir={ar ? "rtl" : "ltr"} lang={locale}>
      {(title || instructions) && (
        <header className="forms-preview-intro">
          {title && <h2>{title}</h2>}
          {instructions && <p>{instructions}</p>}
        </header>
      )}
      {sections.map(({ heading, rows }) => (
        <section
          key={rows[0].question.question_key}
          className="forms-preview-section"
        >
          {heading && <h3>{heading}</h3>}
          {rows.map(({ question, number }) => (
            <div
              key={question.question_key}
              className="forms-preview-answer"
              data-question={question.question_key}
              tabIndex={-1}
            >
              {lookups && (
                <FollowUp
                  blueprint={blueprint}
                  question={question}
                  lookups={lookups}
                  locale={locale}
                />
              )}
              {question.question_type === "file" && renderFile ? (
                renderFile(question)
              ) : (
                <AnswerField
                  question={question}
                  number={number}
                  answer={answers[question.question_key]}
                  label={label}
                  ar={ar}
                  onChange={(value) => onChange(question.question_key, value)}
                />
              )}
              {invalid === question.question_key && (
                <p role="alert" className="forms-message">
                  {ar
                    ? "أجب عن هذا السؤال للمتابعة."
                    : "Answer this question to continue."}
                </p>
              )}
            </div>
          ))}
        </section>
      ))}
      {!visible.length && (
        <p>{ar ? "لا توجد أسئلة ظاهرة." : "No visible questions."}</p>
      )}
      {feedback.map((rule) => (
        <p className="forms-message" key={rule.group}>
          {label(rule.failure_message_en, rule.failure_message_ar)}
        </p>
      ))}
    </div>
  );
}
export function AnswerField({
  question,
  number,
  answer,
  label,
  ar,
  onChange,
}: {
  question: Question;
  number?: string;
  answer: Answers[string] | undefined;
  ar: boolean;
  label: (en?: string | null, ar?: string | null) => string;
  onChange: (value: Answers[string]) => void;
}) {
  const title =
    label(question.text_en, question.text_ar) ||
    (ar ? "سؤال بلا عنوان" : "Untitled question");
  const marker =
    (number ? "\u2066" + number + "\u2069 · " : "") +
    title +
    (question.is_required ? " *" : "");
  const help = label(question.help_en, question.help_ar);
  const helpId = useId();
  const multiple = Array.isArray(answer) ? answer : [];
  let field;
  switch (question.question_type) {
    case "single_select":
      field = (
        <Dropdown
          label={marker}
          hint={help}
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
        <fieldset
          className="forms-preview-checks"
          aria-describedby={help ? helpId : undefined}
        >
          <legend>{marker}</legend>
          {help && (
            <span id={helpId} className="forms-answer-hint">
              {help}
            </span>
          )}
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
          hint={help}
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
          <span>{marker}</span>
          {help && (
            <span id={helpId} className="forms-answer-hint">
              {help}
            </span>
          )}
          <input
            type="file"
            aria-describedby={help ? helpId : undefined}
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
          hint={help}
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
  return field;
}

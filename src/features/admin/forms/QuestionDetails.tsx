import { Button } from "../../../components/ui/primitives";
import { DeleteDraftButton, useFormsOperation, VersionBar } from "./Editors";
import { FormMessage, useFormsText, useName } from "./fields";
import { QuestionPreview } from "./FormPreview";
import type { BankDetail, Category, Lookups, Question } from "./model";
import { questionLabel } from "./RulesEditor";
import { formsStore } from "./store";

export function QuestionDetails({
  record,
  categories,
  lookups,
  onBack,
  onEdit,
  onUpdate,
  onDeleted,
}: {
  record: BankDetail;
  categories: Category[];
  lookups: Lookups;
  onBack: () => void;
  onEdit: (settingsOnly: boolean) => void;
  onUpdate: (updated: BankDetail) => void;
  onDeleted: () => void;
}) {
  const t = useFormsText();
  const name = useName();
  const operation = useFormsOperation();
  const disabled = operation.busy || operation.stale;
  const { question, settings } = record;
  const categoryLabels = categories
    .filter((category) => settings.category_ids.includes(category.id))
    .map(name);
  const scope = lookups.usage_scopes.find(
    (item) => item.code === record.usage_scope,
  );
  const bankFacts = [
    [t("Usage", "الاستخدام"), scope ? name(scope) : ""],
    [
      t("Saved in", "محفوظ في"),
      categoryLabels.join(" · ") ||
        (!settings.category_ids.length ? t("Uncategorized", "غير مصنف") : ""),
    ],
    [
      t("Bank availability", "التوفر في بنك الأسئلة"),
      settings.is_active ? t("Active", "نشط") : t("Inactive", "غير نشط"),
    ],
  ];
  return (
    <section className="forms-workspace forms-stack">
      <div>
        <Button
          type="button"
          variant="secondary"
          onClick={onBack}
          disabled={operation.busy}
        >
          {t("Back to questions", "العودة إلى الأسئلة")}
        </Button>
      </div>
      <div className="forms-between">
        <h1>{questionLabel(question, t)}</h1>
        <div className="forms-inline">
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={() => onEdit(true)}
          >
            {t("Question settings", "إعدادات السؤال")}
          </Button>
          {record.status === "draft" && (
            <Button
              type="button"
              disabled={disabled}
              onClick={() => onEdit(false)}
            >
              {t("Edit draft", "تعديل المسودة")}
            </Button>
          )}
        </div>
      </div>
      <VersionBar
        record={record}
        lookups={lookups}
        busy={disabled}
        onAction={(action) =>
          void operation.run(async () =>
            onUpdate(
              await formsStore.questionAction(
                record.version_id,
                action,
                record.row_version,
              ),
            ),
          )
        }
      />
      <DeleteDraftButton
        kind="question"
        record={record}
        busy={disabled}
        onDelete={(remove) =>
          void operation.run(async () => {
            await remove();
            onDeleted();
          })
        }
      />
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      {operation.stale && (
        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              void operation.run(
                async () =>
                  onUpdate(await formsStore.question(record.version_id)),
                true,
              )
            }
          >
            {t("Reload latest version", "إعادة تحميل أحدث نسخة")}
          </Button>
        </div>
      )}
      <QuestionFacts
        question={question}
        lookups={lookups}
        extraFacts={bankFacts}
      />
      <QuestionPreview question={question} />
    </section>
  );
}

export function QuestionFacts({
  question,
  lookups,
  extraFacts = [],
}: {
  question: Question;
  lookups: Lookups;
  extraFacts?: readonly (readonly string[])[];
}) {
  const t = useFormsText();
  const name = useName();
  const format = lookups.answer_formats.find(
    (item) => item.code === question.question_type,
  );
  const yesNo = (value: boolean) => (value ? t("Yes", "نعم") : t("No", "لا"));
  const limits = [
    [
      t("Minimum characters", "أقل عدد من الأحرف"),
      question.validation_rules.min_length,
    ],
    [
      t("Maximum characters", "أقصى عدد من الأحرف"),
      question.validation_rules.max_length,
    ],
    [t("Minimum value", "أقل قيمة"), question.validation_rules.minimum],
    [t("Maximum value", "أعلى قيمة"), question.validation_rules.maximum],
    [
      t("Minimum selections", "أقل عدد من الاختيارات"),
      question.validation_rules.min_items,
    ],
    [
      t("Maximum selections", "أقصى عدد من الاختيارات"),
      question.validation_rules.max_items,
    ],
  ].flatMap(([label, value]) =>
    value == null ? [] : [[String(label), String(value)] as const],
  );
  const facts = [
    [t("Question in English", "السؤال بالإنجليزية"), question.text_en],
    [t("Question in Arabic", "السؤال بالعربية"), question.text_ar],
    [t("Answer format", "نوع الإجابة"), format ? name(format) : ""],
    ...extraFacts,
    [t("Required answer", "إجابة مطلوبة"), yesNo(question.is_required)],
    [t("Sensitive answer", "إجابة حساسة"), yesNo(question.is_sensitive)],
    [t("Help text in English", "النص المساعد بالإنجليزية"), question.help_en],
    [t("Help text in Arabic", "النص المساعد بالعربية"), question.help_ar],
    [
      t("Worker form section heading", "عنوان القسم في نموذج العامل"),
      t(question.section_title_en ?? "", question.section_title_ar ?? ""),
    ],
    ...limits,
  ];
  return (
    <>
      <section className="forms-card forms-stack">
        <h2>{t("Question details", "تفاصيل السؤال")}</h2>
        <dl className="forms-facts">
          {facts
            .filter(([, value]) => !!value)
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
        </dl>
      </section>
      {question.options.length > 0 && (
        <section className="forms-card forms-stack">
          <h2>{t("Answer choices", "خيارات الإجابة")}</h2>
          <ul className="forms-results">
            {question.options.map((option) => (
              <li key={option.option_key}>
                <bdi>{t(option.label_en, option.label_ar)}</bdi>
                <p lang={t("ar", "en")}>
                  <bdi>{t(option.label_ar, option.label_en)}</bdi>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

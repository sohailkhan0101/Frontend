import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/primitives";
import {
  Bilingual,
  Check,
  Dropdown,
  Text,
  useFormsText,
  useName,
} from "./fields";
import {
  referenceKinds,
  type Lookups,
  type Option,
  type Question,
  type ReferenceKind,
  type References,
} from "./model";
import { choice, numeric } from "./rules";

export function QuestionFields({
  question,
  onChange,
  lookups,
  references,
  showSectionHeading = true,
  onFollowUp,
}: {
  question: Question;
  onChange: (value: Question) => void;
  lookups: Lookups;
  references?: References;
  showSectionHeading?: boolean;
  onFollowUp?: (answer: string | boolean) => void;
}) {
  const t = useFormsText();
  const set = (values: Partial<Question>) =>
    onChange({ ...question, ...values });
  const { question_type: format, validation_rules: limits, options } = question;
  const bounds:
    | [keyof Question["validation_rules"], keyof Question["validation_rules"]]
    | undefined = numeric(format)
    ? ["minimum", "maximum"]
    : choice(format) || format === "file"
      ? ["min_items", "max_items"]
      : format === "short_text" || format === "paragraph"
        ? ["min_length", "max_length"]
        : undefined;
  const boundNames = {
    minimum: t("Minimum value", "أقل قيمة"),
    maximum: t("Maximum value", "أعلى قيمة"),
    min_length: t("Minimum characters", "أقل عدد من الأحرف"),
    max_length: t("Maximum characters", "أقصى عدد من الأحرف"),
    min_items: t("Minimum selections", "أقل عدد من الاختيارات"),
    max_items: t("Maximum selections", "أقصى عدد من الاختيارات"),
  };
  function move(from: number, to: number) {
    const next = [...options];
    [next[from], next[to]] = [next[to], next[from]];
    set({ options: next });
  }
  return (
    <div className="forms-stack">
      <Bilingual
        label={["Question", "السؤال"]}
        en={question.text_en}
        ar={question.text_ar}
        required
        onEn={(text_en) => set({ text_en })}
        onAr={(text_ar) => set({ text_ar })}
      />
      <Dropdown
        label={t("Answer format", "نوع الإجابة")}
        value={format}
        items={lookups.answer_formats.map((entry) => ({
          value: entry.code,
          label: t(entry.name_en, entry.name_ar),
        }))}
        onChange={(question_type) =>
          question_type &&
          set({
            question_type,
            validation_rules: {},
            options: choice(question_type) && choice(format) ? options : [],
          })
        }
      />
      <Bilingual
        label={["Help text", "النص المساعد"]}
        en={question.help_en}
        ar={question.help_ar}
        multiline
        onEn={(help_en) => set({ help_en: help_en || null })}
        onAr={(help_ar) => set({ help_ar: help_ar || null })}
      />
      {showSectionHeading && (
        <div className="forms-stack">
          <Bilingual
            label={[
              "Worker form section heading",
              "عنوان القسم في نموذج العامل",
            ]}
            en={question.section_title_en}
            ar={question.section_title_ar}
            onEn={(section_title_en) =>
              set({ section_title_en: section_title_en || null })
            }
            onAr={(section_title_ar) =>
              set({ section_title_ar: section_title_ar || null })
            }
          />
          <p className="forms-hint">
            {t(
              "Optional. Workers see this heading above the question. Consecutive questions with the same heading appear under it.",
              "اختياري. يظهر هذا العنوان للعامل فوق السؤال. تظهر الأسئلة المتتالية التي تحمل نفس العنوان تحته.",
            )}
          </p>
        </div>
      )}
      <div className="forms-inline">
        <Check
          label={t("Required answer", "إجابة مطلوبة")}
          checked={question.is_required}
          onChange={(is_required) => set({ is_required })}
        />
        <Check
          label={t("Sensitive answer", "إجابة حساسة")}
          checked={question.is_sensitive}
          onChange={(is_sensitive) => set({ is_sensitive })}
        />
      </div>
      {bounds && (
        <div className="forms-grid">
          {bounds.map((field) => (
            <Text
              key={field}
              label={boundNames[field]}
              value={limits[field] ?? ""}
              type="number"
              min={
                numeric(format)
                  ? undefined
                  : field === "max_length" || field === "max_items"
                    ? 1
                    : 0
              }
              step={format === "decimal" ? "any" : 1}
              onChange={(value) =>
                set({
                  validation_rules: {
                    ...limits,
                    [field]: value === "" ? null : Number(value),
                  },
                })
              }
            />
          ))}
        </div>
      )}
      {format === "boolean" && onFollowUp && (
        <fieldset className="forms-stack">
          <legend>{t("Answer choices", "خيارات الإجابة")}</legend>
          {[true, false].map((answer) => (
            <div className="forms-between" key={String(answer)}>
              <strong>{answer ? t("Yes", "نعم") : t("No", "لا")}</strong>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onFollowUp(answer)}
              >
                {t("Add follow-up", "إضافة سؤال متابعة")}
              </Button>
            </div>
          ))}
        </fieldset>
      )}
      {choice(format) && (
        <fieldset className="forms-stack">
          <legend>{t("Answer choices", "خيارات الإجابة")}</legend>
          {options.map((option, index) => (
            <div key={option.option_key} className="forms-card forms-stack">
              <div className="forms-between">
                <strong>
                  {option.label_en || option.label_ar
                    ? t(
                        option.label_en || option.label_ar,
                        option.label_ar || option.label_en,
                      )
                    : t("New choice", "خيار جديد")}
                </strong>
                <div className="forms-inline">
                  {onFollowUp && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => onFollowUp(option.option_key)}
                    >
                      {t("Add follow-up", "إضافة سؤال متابعة")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={!index}
                    onClick={() => move(index, index - 1)}
                    aria-label={t("Move choice up", "نقل الخيار لأعلى")}
                  >
                    <ChevronUp size={16} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={index === options.length - 1}
                    onClick={() => move(index, index + 1)}
                    aria-label={t("Move choice down", "نقل الخيار لأسفل")}
                  >
                    <ChevronDown size={16} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      set({
                        options: options.filter(
                          (_, current) => current !== index,
                        ),
                      })
                    }
                    aria-label={t("Remove choice", "إزالة الخيار")}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </div>
              <OptionFields
                option={option}
                references={references}
                onChange={(next) =>
                  set({
                    options: options.map((item, current) =>
                      current === index ? next : item,
                    ),
                  })
                }
              />
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const key = crypto.randomUUID();
                set({
                  options: [
                    ...options,
                    {
                      option_key: key,
                      value_code: key,
                      label_en: "",
                      label_ar: "",
                    },
                  ],
                });
              }}
            >
              <Plus size={16} />
              {t("Add choice", "إضافة خيار")}
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
function OptionFields({
  option,
  references,
  onChange,
}: {
  option: Option;
  references?: References;
  onChange: (next: Option) => void;
}) {
  const t = useFormsText();
  const name = useName();
  const [kind, setKind] = useState<ReferenceKind | "">(
    referenceKinds.find((field) => option[field]) ?? "",
  );
  const kinds = [
    { value: "language_id", label: t("Language", "اللغة") },
    { value: "country_id", label: t("Country", "الدولة") },
    { value: "taxonomy_credential_id", label: t("Credential", "المؤهل") },
  ] as const;
  function cleared() {
    return {
      ...option,
      language_id: null,
      country_id: null,
      taxonomy_credential_id: null,
    };
  }
  return (
    <>
      <div className="forms-grid">
        <Dropdown
          label={t("Choice source", "مصدر الخيار")}
          empty={t("Custom choice", "خيار مخصص")}
          items={kinds}
          value={kind}
          onChange={(value) => {
            setKind(value);
            onChange(cleared());
          }}
        />
        {kind && (
          <Dropdown
            label={t("Catalogue choice", "الخيار المرجعي")}
            searchable
            items={(references?.[kind] ?? []).map((row) => ({
              value: row.id,
              label: name(row),
            }))}
            empty={t("Choose an entry", "اختر عنصرًا")}
            value={option[kind] ?? ""}
            onChange={(value) => {
              const reference = references?.[kind].find(
                (row) => row.id === value,
              );
              if (reference)
                onChange({
                  ...cleared(),
                  [kind]: reference.id,
                  label_en: reference.name_en,
                  label_ar: reference.name_ar,
                });
              else onChange(cleared());
            }}
          />
        )}
      </div>
      <Bilingual
        label={["Choice label", "اسم الخيار"]}
        en={option.label_en}
        ar={option.label_ar}
        required
        onEn={(label_en) => onChange({ ...option, label_en })}
        onAr={(label_ar) => onChange({ ...option, label_ar })}
      />
    </>
  );
}

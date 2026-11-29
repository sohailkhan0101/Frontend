import { CornerDownRight } from "lucide-react";
import { useFormsText } from "./fields";
import type { Blueprint, Lookups, Question } from "./model";

export function FollowUp({
  blueprint,
  question,
  lookups,
  locale,
}: {
  blueprint: Blueprint;
  question: Question;
  lookups: Lookups;
  locale?: "en" | "ar";
}) {
  const uiText = useFormsText();
  const t = (en: string, ar: string) =>
    locale ? (locale === "ar" ? ar : en) : uiText(en, ar);
  if (!question.visibility_group) return null;
  const group = blueprint.groups.find(
    (item) => item.key === question.visibility_group,
  );
  const conditions = (group?.conditions ?? []).flatMap((condition) => {
    const source = blueprint.questions.find(
      (item) => item.question_key === condition.source_key,
    );
    if (!source) return [];
    const name = t(source.text_en, source.text_ar);
    if (!name.trim()) return [];
    const operator = lookups.operators.find(
      (item) => item.code === condition.operator,
    );
    const comparison = (value: unknown) => {
      if (typeof value === "boolean")
        return value ? t("Yes", "نعم") : t("No", "لا");
      if (typeof value === "number") return String(value);
      if (typeof value !== "string") return "";
      const option = source.options.find((item) => item.option_key === value);
      if (option) return t(option.label_en, option.label_ar);
      return source.question_type === "single_select" ||
        source.question_type === "multi_select"
        ? ""
        : value;
    };
    const value = condition.option_key ?? condition.comparison_value;
    const values = (Array.isArray(value) ? value : [value])
      .map(comparison)
      .filter(Boolean);
    const verb =
      condition.operator === "equals" || condition.operator === "eq"
        ? t("is", "يساوي")
        : operator
          ? t(operator.name_en, operator.name_ar).toLocaleLowerCase()
          : t("matches its rule", "يطابق قاعدته");
    return [
      t(`“${name}”`, `«${name}»`) +
        " " +
        verb +
        (values.length ? " " + values.join(t(", ", "، ")) : ""),
    ];
  });
  const joiner =
    group?.match_mode === "any" ? t(" or ", " أو ") : t(" and ", " و");
  return (
    <div className="forms-follow-up">
      <CornerDownRight size={14} aria-hidden="true" />
      <span>
        <strong>{t("Follow-up", "سؤال متابعة")}</strong>
        {conditions.length > 0 && (
          <>
            {" "}
            · {t("Shown when", "يظهر عندما")} {conditions.join(joiner)}
          </>
        )}
      </span>
    </div>
  );
}

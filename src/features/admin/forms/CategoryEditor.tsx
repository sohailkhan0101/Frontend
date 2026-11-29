import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog } from "../../../components/ui/primitives";
import { bankDirectory } from "./directories";
import { BankPicker } from "./BankPicker";
import { QuestionEditor, useFormsOperation } from "./Editors";
import {
  Bilingual,
  Check,
  Dropdown,
  FormMessage,
  useFormsText,
  useName,
} from "./fields";
import type { BankDetail, Category, Lookups, Scope } from "./model";
import { formsStore } from "./store";

export function CategoryEditor({
  record,
  lookups,
  categories,
  onClose,
  onSaved,
}: {
  record?: Category;
  lookups: Lookups;
  categories: Category[];
  onClose: () => void;
  onSaved: (category: Category, continueAdding: boolean) => void;
}) {
  const t = useFormsText();
  const name = useName();
  const operation = useFormsOperation();
  const [saved, setSaved] = useState(record);
  const [adding, setAdding] = useState(false);
  const members = useQuery({
    enabled: !!saved,
    queryKey: ["dynamic-forms", "category-members", saved?.id],
    queryFn: () => bankDirectory(saved!.id),
  });
  const [values, setValues] = useState(() => {
    if (record) {
      const { id: _id, ...fields } = record;
      return fields;
    }
    return {
      name_en: "",
      name_ar: "",
      description_en: "",
      description_ar: "",
      usage_scope: "both" as Scope,
      is_active: true,
    };
  });
  async function save(continueAdding: boolean) {
    const name_en = values.name_en.trim();
    const name_ar = values.name_ar.trim();
    if (!name_en || !name_ar) return;
    await operation.run(async () => {
      const category = await formsStore.saveCategory(
        { ...values, name_en, name_ar },
        saved?.id,
      );
      setSaved(category);
      setAdding(continueAdding);
      onSaved(category, continueAdding);
    }, true);
  }
  return (
    <section className="forms-workspace forms-stack">
      <div className="forms-between">
        <h1>{saved ? name(saved) : t("Add category", "إضافة فئة")}</h1>
        <Button
          type="button"
          variant="secondary"
          disabled={operation.busy}
          onClick={onClose}
        >
          {t("Back to Question Bank", "العودة إلى بنك الأسئلة")}
        </Button>
      </div>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      <form
        className="forms-stack"
        onSubmit={(event) => {
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          void save(submitter?.getAttribute("value") === "add-questions");
        }}
      >
        <Bilingual
          label={["Category name", "اسم الفئة"]}
          en={values.name_en}
          ar={values.name_ar}
          required
          onEn={(name_en) => setValues({ ...values, name_en })}
          onAr={(name_ar) => setValues({ ...values, name_ar })}
        />
        <Bilingual
          label={["Description", "الوصف"]}
          en={values.description_en}
          ar={values.description_ar}
          multiline
          onEn={(description_en) => setValues({ ...values, description_en })}
          onAr={(description_ar) => setValues({ ...values, description_ar })}
        />
        <Dropdown
          label={t("Usage", "الاستخدام")}
          value={values.usage_scope}
          items={lookups.usage_scopes.map((row) => ({
            value: row.code as Scope,
            label: name(row),
          }))}
          onChange={(usage_scope) => {
            if (usage_scope) setValues({ ...values, usage_scope });
          }}
        />
        <Check
          label={t("Active", "نشطة")}
          checked={values.is_active}
          onChange={(is_active) => setValues({ ...values, is_active })}
        />
        <div className="forms-inline">
          <Button type="submit" disabled={operation.busy}>
            {t("Save category", "حفظ الفئة")}
          </Button>
        </div>
        <section className="forms-card forms-stack">
          <div className="forms-between">
            <h2>{t("Questions in this category", "أسئلة هذه الفئة")}</h2>
            <Button
              type="submit"
              value="add-questions"
              variant="secondary"
              disabled={operation.busy || !values.is_active}
            >
              {t("Add", "إضافة")}
            </Button>
          </div>
          {saved && members.isPending ? (
            <FormMessage>
              {t("Loading questions…", "جارٍ تحميل الأسئلة…")}
            </FormMessage>
          ) : members.isError ? (
            <FormMessage error>
              {t("Unable to load questions.", "تعذّر تحميل الأسئلة.")}
            </FormMessage>
          ) : members.data?.length ? (
            <ul className="forms-results">
              {members.data.map((row) => (
                <li key={row.id}>
                  <bdi>{t(row.text_en, row.text_ar)}</bdi>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {t(
                "No questions in this category yet.",
                "لا توجد أسئلة في هذه الفئة بعد.",
              )}
            </p>
          )}
        </section>
      </form>
      {adding && saved && (
        <CategoryQuestionsPicker
          category={saved}
          categories={categories}
          lookups={lookups}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  );
}

export function CategoryQuestionsPicker({
  category,
  categories,
  onClose,
  lookups,
}: {
  category: Category;
  categories: Category[];
  lookups: Lookups;
  onClose: () => void;
}) {
  const t = useFormsText();
  const [mode, setMode] = useState<"choose" | "new" | "existing">("choose");
  const client = useQueryClient();
  const references = useQuery({
    enabled: mode === "new",
    queryKey: ["dynamic-forms", "references"],
    queryFn: formsStore.references,
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["dynamic-forms"] });
  async function add(questions: BankDetail[]) {
    const distinct = new Map(
      questions.map((question) => [question.id, question.version_id]),
    );
    try {
      for (const versionId of distinct.values()) {
        const { id, settings } = await formsStore.question(versionId);
        if (!settings.category_ids.includes(category.id)) {
          await formsStore.questionSettings(id, {
            ...settings,
            category_ids: [...settings.category_ids, category.id],
          });
        }
      }
      onClose();
    } finally {
      await client.invalidateQueries({ queryKey: ["dynamic-forms"] });
    }
  }
  if (mode === "new")
    return (
      <QuestionEditor
        categoryContext={category}
        categories={categories}
        lookups={lookups}
        references={references.data}
        onClose={onClose}
        onUpdate={(_, keepOpen) => {
          void refresh();
          if (!keepOpen) onClose();
        }}
        onDeleted={() => {
          void refresh();
          onClose();
        }}
      />
    );
  return (
    <Dialog
      open
      title={
        mode === "existing"
          ? t("Add existing question", "إضافة سؤال موجود")
          : t("Add questions to this category", "إضافة أسئلة إلى هذه الفئة")
      }
      onClose={onClose}
    >
      {mode === "choose" ? (
        <div className="forms-inline">
          <Button type="button" onClick={() => setMode("new")}>
            {t("New question", "سؤال جديد")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setMode("existing")}
          >
            {t("Add existing question", "إضافة سؤال موجود")}
          </Button>
        </div>
      ) : (
        <BankPicker
          targetCategory={category}
          scope={category.usage_scope}
          categories={categories}
          onAdd={add}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

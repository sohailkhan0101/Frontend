import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Plus, Trash2, X } from "lucide-react";
import { Button, Dialog } from "../../../components/ui/primitives";
import { apiError } from "../../../api/client";
import { useFormsAccess } from "./access";
import { BankPicker } from "./BankPicker";
import { FormPreviewScreen, useQuestionPreview } from "./FormPreview";
import {
  addFollowUp,
  changePlacement,
  moveSibling,
  supportsFollowUps,
  orderedBlueprint,
  questionOutline,
  updateTrigger,
} from "./placements";
import { FollowUp } from "./FollowUp";
import { QuestionFields } from "./QuestionFields";
import {
  EligibilityEditor,
  questionLabel,
  ConditionGroupFields,
} from "./RulesEditor";
import {
  Bilingual,
  Check,
  Dropdown,
  FormMessage,
  scopeCompatible,
  useFormsText,
  useName,
} from "./fields";
import {
  blankBlueprint,
  importQuestion,
  newQuestion,
  type BankDetail,
  type Blueprint,
  type Category,
  type FormDetail,
  type Lookups,
  type Question,
  type References,
  type Scope,
  type Target,
} from "./model";
import { choice, ruleIssues } from "./rules";
import { draftDeletion, formsStore } from "./store";

export function useFormsOperation() {
  const t = useFormsText();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  async function run(action: () => Promise<void>, reload = false) {
    if (running.current || (stale && !reload)) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      setStale(false);
    } catch (failure) {
      const problem = apiError(failure);
      setStale(problem.status === 409);
      setError(
        problem.status === 409
          ? t(
              "The record changed. Reload it before trying again.",
              "تغيّر السجل. أعد تحميله قبل المحاولة مرة أخرى.",
            )
          : problem.safeMessage ||
              t(
                "Unable to complete this action. Try again.",
                "تعذّر إكمال الإجراء. حاول مجددًا.",
              ),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error, stale };
}

function ScopeField({
  value,
  onChange,
  lookups,
  context,
  categoryScope,
}: {
  value: Scope;
  onChange: (value: Scope) => void;
  lookups: Lookups;
  context?: Target;
  categoryScope?: Scope;
}) {
  const t = useFormsText();
  return (
    <Dropdown
      label={t("Usage", "الاستخدام")}
      value={value}
      disabled={!!context}
      items={lookups.usage_scopes
        .filter(
          (row) =>
            !categoryScope || scopeCompatible(categoryScope, row.code as Scope),
        )
        .map((row) => ({
          value: row.code,
          label: t(row.name_en, row.name_ar),
        }))}
      onChange={(value) => {
        if (value === "role" || value === "job" || value === "both")
          onChange(value);
      }}
    />
  );
}

function Categories({
  selected,
  categories,
  scope,
  onChange,
  locked,
}: {
  selected: string[];
  categories: Category[];
  scope: Scope;
  onChange: (value: string[]) => void;
  locked?: string;
}) {
  const t = useFormsText();
  const name = useName();
  const available = categories.filter(
    (category) =>
      !selected.includes(category.id) &&
      category.is_active &&
      scopeCompatible(category.usage_scope, scope),
  );
  const chosen = categories.filter((category) =>
    selected.includes(category.id),
  );
  return (
    <fieldset className="forms-category-picker">
      <legend>{t("Save this question in", "حفظ هذا السؤال في")}</legend>
      <Dropdown
        label={t("Add category", "إضافة فئة")}
        value=""
        searchable
        empty={t("Choose a category", "اختر فئة")}
        disabled={!available.length}
        items={available.map((category) => ({
          value: category.id,
          label: name(category),
        }))}
        onChange={(id) => {
          if (id && !selected.includes(id)) onChange([...selected, id]);
        }}
      />
      {chosen.length > 0 ? (
        <ul
          className="forms-category-tags"
          aria-label={t("Selected categories", "الفئات المحددة")}
        >
          {chosen.map((category) => (
            <li key={category.id} className="forms-badge">
              {name(category)}
              {category.id !== locked && (
                <button
                  type="button"
                  aria-label={t(
                    "Remove " + name(category),
                    "إزالة " + name(category),
                  )}
                  onClick={() =>
                    onChange(selected.filter((id) => id !== category.id))
                  }
                >
                  <X size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="forms-hint">
          {t(
            "With no categories selected, this question goes to Uncategorized.",
            "إذا لم تحدد فئة، فسيُحفظ هذا السؤال ضمن غير مصنف.",
          )}
        </p>
      )}
    </fieldset>
  );
}
const differs = (first: unknown, second: unknown) =>
  JSON.stringify(first) !== JSON.stringify(second);
function validQuestion(question: Question) {
  if (!question.text_en.trim() || !question.text_ar.trim()) return false;
  if (
    choice(question.question_type) &&
    (!question.options.length ||
      question.options.some(
        (option) => !option.label_en.trim() || !option.label_ar.trim(),
      ))
  )
    return false;
  const rules = question.validation_rules;
  return [
    [rules.min_length, rules.max_length],
    [rules.min_items, rules.max_items],
    [rules.minimum, rules.maximum],
  ].every(([min, max]) => min == null || max == null || min <= max);
}

export function QuestionEditor({
  record: initialRecord,
  categories,
  lookups,
  references,
  onUpdate,
  onClose,
  onDeleted,
  defaultCategory,
  categoryContext,
  settingsOnly = false,
}: {
  record?: BankDetail;
  categories: Category[];
  lookups: Lookups;
  references?: References;
  onUpdate: (value: BankDetail, keepOpen?: boolean) => void;
  onClose: () => void;
  onDeleted: () => void;
  defaultCategory?: string;
  categoryContext?: Category;
  settingsOnly?: boolean;
}) {
  const t = useFormsText();
  const { publish: canPublish } = useFormsAccess();
  const [record, setRecord] = useState(initialRecord);
  const [question, setQuestion] = useState(record?.question ?? newQuestion);
  const [scope, setScope] = useState<Scope>(
    record?.usage_scope ?? categoryContext?.usage_scope ?? "both",
  );
  const [settings, setSettings] = useState(
    record?.settings ?? {
      row_version: 0,
      category_ids: categoryContext
        ? [categoryContext.id]
        : defaultCategory
          ? [defaultCategory]
          : [],
      is_active: true,
    },
  );
  const [validation, setValidation] = useState("");
  const { toggle: previewToggle, panel: previewPanel } =
    useQuestionPreview(question);
  const operation = useFormsOperation();
  const disabled = operation.busy || operation.stale;
  const editable = record?.status !== "retired";
  const dirty = editable && differs(question, record?.question);
  const settingsDirty = !!record && differs(settings, record.settings);

  async function save(publish: boolean) {
    if (!validQuestion(question)) {
      setValidation(
        t(
          "Complete the question in both languages, add any required choices, and check the limits.",
          "أكمل السؤال باللغتين وأضف الخيارات المطلوبة وتحقق من الحدود.",
        ),
      );
      return;
    }
    setValidation("");
    await operation.run(async () => {
      let draft = record;
      if (dirty && record?.status === "published") {
        draft = await formsStore.questionAction(
          record.version_id,
          "revise",
          record.row_version,
        );
        setRecord(draft);
        onUpdate(draft, true);
      }
      const saved = draft
        ? dirty
          ? await formsStore.saveQuestion(
              draft.version_id,
              draft.row_version,
              question,
            )
          : draft
        : await formsStore.createQuestion({
            code: crypto.randomUUID(),
            usage_scope: scope,
            category_ids: settings.category_ids,
            question,
          });
      if (!publish) {
        onUpdate(saved);
        return;
      }
      // Retain the saved revision if publishing fails so a retry uses the same draft.
      setRecord(saved);
      setQuestion(saved.question);
      setSettings(saved.settings);
      try {
        onUpdate(
          await formsStore.questionAction(
            saved.version_id,
            "publish",
            saved.row_version,
          ),
        );
      } catch (failure) {
        onUpdate(saved, true);
        setValidation(
          t(
            "Your question was saved as a draft. You can try publishing it again.",
            "حُفظ سؤالك كمسودة. يمكنك محاولة نشره مرة أخرى.",
          ),
        );
        throw failure;
      }
    });
  }
  const categoryFields = (
    <Categories
      selected={settings.category_ids}
      categories={categories}
      scope={scope}
      locked={categoryContext?.id}
      onChange={(category_ids) => setSettings({ ...settings, category_ids })}
    />
  );
  return (
    <EditorShell
      heading={
        settingsOnly
          ? t("Question settings", "إعدادات السؤال")
          : record
            ? t("Edit question", "تعديل السؤال")
            : t("New bank question", "سؤال جديد في البنك")
      }
      backLabel={
        initialRecord ? t("Back to question", "العودة إلى السؤال") : undefined
      }
      onClose={onClose}
      dialog={!!categoryContext}
      headerActions={editable && !settingsOnly ? previewToggle : undefined}
      operation={operation}
      reload={
        record && (() => formsStore.question(record.version_id).then(onUpdate))
      }
    >
      {editable && !settingsOnly && previewPanel}
      {settingsOnly && record ? (
        <form
          className="forms-card forms-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void operation.run(async () => {
              await formsStore.questionSettings(record.id, settings);
              onUpdate(await formsStore.question(record.version_id));
            });
          }}
        >
          {categoryFields}
          <Check
            label={t("Available in the bank", "متاح في بنك الأسئلة")}
            checked={settings.is_active}
            onChange={(is_active) => setSettings({ ...settings, is_active })}
          />
          <div>
            <Button type="submit" disabled={disabled || !settingsDirty}>
              {t("Save settings", "حفظ الإعدادات")}
            </Button>
          </div>
        </form>
      ) : (
        editable && (
          <>
            <form
              className="forms-stack"
              onSubmit={(event) => {
                event.preventDefault();
                const submitter = (event.nativeEvent as SubmitEvent).submitter;
                void save(submitter?.getAttribute("value") === "publish");
              }}
            >
              {!record && (
                <div className="forms-card forms-stack">
                  <ScopeField
                    value={scope}
                    lookups={lookups}
                    categoryScope={categoryContext?.usage_scope}
                    onChange={(value) => {
                      setScope(value);
                      setSettings({
                        ...settings,
                        category_ids: settings.category_ids.filter((id) => {
                          const category = categories.find(
                            (row) => row.id === id,
                          );
                          return (
                            category &&
                            scopeCompatible(category.usage_scope, value)
                          );
                        }),
                      });
                    }}
                  />
                  {categoryFields}
                </div>
              )}
              <QuestionFields
                question={question}
                onChange={setQuestion}
                lookups={lookups}
                references={references}
                placement={false}
              />
              {validation && <FormMessage>{validation}</FormMessage>}
              {canPublish && (
                <p className="forms-hint">
                  {t(
                    "Save and publish makes this version available in the Question Bank. Save draft keeps it available for editing.",
                    "الحفظ والنشر يتيح هذه النسخة في بنك الأسئلة. حفظ المسودة يبقيها قابلة للتعديل.",
                  )}
                </p>
              )}
              <div className="forms-inline">
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={disabled || !dirty}
                >
                  {t("Save draft", "حفظ المسودة")}
                </Button>
                {canPublish && (
                  <Button
                    type="submit"
                    value="publish"
                    disabled={
                      disabled || (record?.status === "published" && !dirty)
                    }
                  >
                    {t("Save and publish", "حفظ ونشر")}
                  </Button>
                )}
              </div>
            </form>
            {record && (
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
            )}
          </>
        )
      )}
    </EditorShell>
  );
}

export function DeleteDraftButton({
  kind,
  record,
  busy,
  onDelete,
}: {
  kind: "question" | "form";
  record: BankDetail | FormDetail;
  busy: boolean;
  onDelete: (action: () => Promise<void>) => void;
}) {
  const t = useFormsText();
  if (record.status !== "draft") return null;
  const available = !!draftDeletion();
  const unsupported = t(
    "Draft deletion is available in guest preview. The live API does not support it yet.",
    "حذف المسودة متاح في معاينة الضيف. واجهة الخادم لا تدعمه بعد.",
  );
  return (
    <div className="forms-inline">
      <Button
        type="button"
        variant="ghost"
        disabled={busy || !available}
        className="forms-destructive"
        onClick={() => {
          if (
            !window.confirm(t("Delete this draft?", "هل تريد حذف هذه المسودة؟"))
          )
            return;
          const deleteDraft = draftDeletion();
          if (deleteDraft)
            onDelete(() =>
              deleteDraft(kind, record.version_id, record.row_version),
            );
        }}
      >
        {t("Delete draft", "حذف المسودة")}
      </Button>
      {!available && <span className="forms-hint">{unsupported}</span>}
    </div>
  );
}

export type FormEditorStart =
  | { kind: "new-question" | "bank" }
  | { kind: "question" | "follow-up"; key: string };

export function DefinitionEditor({
  record: sourceRecord,
  start,
  context,
  categories,
  lookups,
  references,
  onUpdate,
  onClose,
  onDeleted = onClose,
}: {
  record?: FormDetail;
  start?: FormEditorStart;
  context?: Target;
  categories: Category[];
  lookups: Lookups;
  references?: References;
  onUpdate: (value: FormDetail, attached?: boolean) => void;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const t = useFormsText();
  const name = useName();
  const client = useQueryClient();
  const [workingDraft, setWorkingDraft] = useState<FormDetail>();
  const record = workingDraft ?? sourceRecord;
  const [newEntry] = useState(() =>
    start?.kind === "new-question" ? newQuestion() : undefined,
  );
  const [blueprint, setBlueprint] = useState(() => {
    const saved = record?.blueprint ?? blankBlueprint;
    return newEntry
      ? { ...saved, questions: [...saved.questions, newEntry] }
      : saved;
  });
  const [scope, setScope] = useState<Scope>(
    record?.usage_scope ?? context?.scope ?? "both",
  );
  const [settings, setSettings] = useState(
    record?.settings ?? {
      row_version: 0,
      name_en: "",
      name_ar: "",
      is_reusable: false,
      is_active: true,
    },
  );
  const [preview, setPreview] = useState(false);
  const [tab, setTab] = useState<"details" | "questions">(
    start ? "questions" : "details",
  );
  const [settingsOpen, setSettingsOpen] = useState(
    sourceRecord?.status === "retired" && !context,
  );
  const [picker, setPicker] = useState(start?.kind === "bank");
  const [openQuestion, setOpenQuestion] = useState(
    start?.kind === "question" || start?.kind === "follow-up"
      ? start.key
      : (newEntry?.question_key ?? ""),
  );
  const bankPanel = useRef<HTMLDivElement>(null);
  const editedQuestion = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!start) return;
    const target = picker ? bankPanel.current : editedQuestion.current;
    target?.scrollIntoView({ block: "nearest" });
  }, [start, picker, openQuestion]);
  const [isRequired, setRequired] = useState(true);
  const [validation, setValidation] = useState("");
  const [bankSave, setBankSave] = useState<Question>();
  const [bankScope, setBankScope] = useState<Scope>(scope);
  const [bankCategories, setBankCategories] = useState<string[]>([]);
  const operation = useFormsOperation();
  const reviseOnSave = record?.status === "published" && !context;
  const editable = !record || record.status === "draft" || reviseOnSave;
  const contentDirty = !!record && differs(blueprint, record.blueprint);
  const settingsDirty = !!record && differs(settings, record.settings);
  const outline = questionOutline(blueprint);
  const [followUpParent, setFollowUpParent] = useState<Question | undefined>(
    () =>
      start?.kind === "follow-up"
        ? blueprint.questions.find(
            (q) =>
              q.question_key === start.key && supportsFollowUps(q, lookups),
          )
        : undefined,
  );
  const focusNewQuestion = useRef(false);
  useEffect(() => {
    if (focusNewQuestion.current && editedQuestion.current) {
      editedQuestion.current
        .querySelector<HTMLButtonElement>(".forms-disclosure")
        ?.focus();
      editedQuestion.current.scrollIntoView({ block: "start" });
      focusNewQuestion.current = false;
    }
  }, [openQuestion]);
  const issues = ruleIssues(blueprint, lookups);
  const compatibleCategories = categories.filter((category) =>
    scopeCompatible(category.usage_scope, scope),
  );
  const reason = {
    source: t(
      "Choose a valid source question and add a condition.",
      "اختر سؤال مصدر صالحًا وأضف شرطًا.",
    ),
    operator: t(
      "Choose an operator supported by this question.",
      "اختر عامل مقارنة يدعمه هذا السؤال.",
    ),
    value: t("Choose a valid comparison value.", "اختر قيمة مقارنة صالحة."),
    cycle: t(
      "This question is part of a circular follow-up rule.",
      "هذا السؤال جزء من قاعدة متابعة دائرية.",
    ),
    target: t(
      "Choose the questions this rule reveals.",
      "اختر الأسئلة التي تعرضها القاعدة.",
    ),
    feedback: t(
      "Provide eligibility feedback in both languages.",
      "أضف رسالة الأهلية باللغتين.",
    ),
  };
  const set = (values: Partial<Blueprint>) =>
    setBlueprint({ ...blueprint, ...values });
  function updateQuestion(question: Question) {
    const previous = blueprint.questions.find(
      (row) => row.question_key === question.question_key,
    );
    if (previous) setBlueprint(changePlacement(blueprint, previous, question));
  }
  function removeQuestion(question: Question) {
    setBlueprint(changePlacement(blueprint, question));
  }
  async function save() {
    if (
      settings.is_reusable &&
      (!settings.name_en?.trim() || !settings.name_ar?.trim())
    ) {
      setValidation(
        t(
          "Enter a library name in both languages.",
          "أدخل اسم المكتبة باللغتين.",
        ),
      );
      return;
    }
    const invalidQuestion = blueprint.questions.find(
      (question) => !validQuestion(question),
    );
    if (invalidQuestion || issues.length) {
      setTab("questions");
      if (invalidQuestion) setOpenQuestion(invalidQuestion.question_key);
      setValidation(
        t(
          "Review the questions, choices, and rules before saving.",
          "راجع الأسئلة والخيارات والقواعد قبل الحفظ.",
        ),
      );
      return;
    }
    setValidation("");
    await operation.run(async () => {
      if (record) {
        const draft = reviseOnSave
          ? await formsStore.formAction(
              record.version_id,
              "revise",
              record.row_version,
            )
          : record;
        if (reviseOnSave) {
          // Keep the allocated version so a failed save can be retried on the same draft.
          setWorkingDraft(draft);
          void client.invalidateQueries({ queryKey: ["dynamic-forms"] });
        }
        onUpdate(
          await formsStore.saveForm(
            draft.version_id,
            draft.row_version,
            orderedBlueprint(blueprint),
          ),
        );
      } else
        onUpdate(
          await formsStore.createForm({
            name_en: settings.name_en || null,
            name_ar: settings.name_ar || null,
            usage_scope: scope,
            is_reusable: settings.is_reusable,
            blueprint: orderedBlueprint(blueprint),
          }),
        );
    });
  }
  async function bankUpdate(question: Question) {
    if (!question.source_template_version_id) return;
    await operation.run(async () => {
      const current = await formsStore.question(
        question.source_template_version_id!,
      );
      let latest: BankDetail | undefined;
      const filters = { status: "published" as const, page: 1, page_size: 50 };
      for (let page = 1; ; page++) {
        const result = await formsStore.questions({ ...filters, page });
        const match = result.items
          .filter(
            (row) =>
              row.id === current.id &&
              row.version_number >
                (latest?.version_number ?? current.version_number),
          )
          .sort((a, b) => b.version_number - a.version_number)[0];
        if (match) latest = await formsStore.question(match.version_id);
        if (page * result.page_size >= result.total) break;
      }
      if (!latest) {
        setValidation(
          t(
            "This question already uses the latest published bank version.",
            "يستخدم السؤال أحدث نسخة منشورة في البنك.",
          ),
        );
        return;
      }
      setValidation(
        t(
          "Bank wording and choices updated. Review any affected rules.",
          "تم تحديث نص السؤال وخياراته. راجع القواعد المتأثرة.",
        ),
      );
      updateQuestion({
        ...importQuestion(latest, question.question_key),
        visibility_group: question.visibility_group,
        is_required: question.is_required,
      });
    });
  }
  if (preview)
    return (
      <FormPreviewScreen
        blueprint={blueprint}
        lookups={lookups}
        onBack={() => setPreview(false)}
      />
    );
  return (
    <EditorShell
      heading={
        record
          ? name({
              ...record,
              ...record.settings,
              title_en: blueprint.title_en,
              title_ar: blueprint.title_ar,
            }) || t("Untitled form", "نموذج بلا عنوان")
          : t("New form", "نموذج جديد")
      }
      onClose={onClose}
      backLabel={
        record && !context ? t("Back to form", "العودة إلى النموذج") : undefined
      }
      operation={operation}
      reload={
        record && (() => formsStore.form(record.version_id).then(onUpdate))
      }
    >
      {context && <p>{context.label}</p>}
      {record && (record.status === "draft" || context) && (
        <VersionBar
          record={record}
          lookups={lookups}
          busy={
            operation.busy || operation.stale || contentDirty || settingsDirty
          }
          blockPublish={!!issues.length || !blueprint.questions.length}
          customPublish={
            context && record.status === "draft"
              ? () =>
                  void operation.run(async () =>
                    onUpdate(
                      await formsStore.formAction(
                        record.version_id,
                        "publish",
                        record.row_version,
                        {
                          scope: context.scope,
                          target_id: context.id,
                          is_required: isRequired,
                        },
                      ),
                      true,
                    ),
                  )
              : undefined
          }
          onAction={(action) =>
            void operation.run(async () =>
              onUpdate(
                await formsStore.formAction(
                  record.version_id,
                  action,
                  record.row_version,
                ),
              ),
            )
          }
        />
      )}
      {record && (
        <DeleteDraftButton
          kind="form"
          record={record}
          busy={operation.busy || operation.stale}
          onDelete={(remove) =>
            void operation.run(async () => {
              await remove();
              await client.invalidateQueries({ queryKey: ["dynamic-forms"] });
              onDeleted();
            })
          }
        />
      )}
      {context && record?.status === "draft" && (
        <Check
          label={t("Required form", "نموذج إلزامي")}
          checked={isRequired}
          onChange={setRequired}
        />
      )}
      {editable && !settingsOpen && (
        <form
          className="forms-stack"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div
            className="forms-tabs"
            aria-label={t("Form editor", "محرر النموذج")}
          >
            <button
              type="button"
              aria-pressed={tab === "details"}
              onClick={() => setTab("details")}
            >
              {t("Details", "التفاصيل")}
            </button>
            <button
              type="button"
              aria-pressed={tab === "questions"}
              onClick={() => setTab("questions")}
            >
              {t("Questions", "الأسئلة")} · {blueprint.questions.length}
            </button>
          </div>
          <div className="forms-stack" hidden={tab !== "details"}>
            {!record && (
              <>
                <ScopeField
                  value={scope}
                  onChange={setScope}
                  lookups={lookups}
                  context={context}
                />
                {!context && (
                  <LibrarySettings settings={settings} onChange={setSettings} />
                )}
              </>
            )}
            <Bilingual
              label={["Form title", "عنوان النموذج"]}
              en={blueprint.title_en}
              ar={blueprint.title_ar}
              onEn={(title_en) => set({ title_en })}
              onAr={(title_ar) => set({ title_ar })}
            />
            <Bilingual
              label={["Instructions", "التعليمات"]}
              en={blueprint.instructions_en}
              ar={blueprint.instructions_ar}
              multiline
              onEn={(instructions_en) => set({ instructions_en })}
              onAr={(instructions_ar) => set({ instructions_ar })}
            />
          </div>
          <div className="forms-stack" hidden={tab !== "questions"}>
            <section className="forms-stack">
              <div className="forms-between">
                <h2>{t("Questions", "الأسئلة")}</h2>
                <div className="forms-inline">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const question = newQuestion();
                      set({ questions: [...blueprint.questions, question] });
                      focusNewQuestion.current = true;
                      setOpenQuestion(question.question_key);
                    }}
                  >
                    <Plus size={16} />
                    {t("Add question", "إضافة سؤال")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setPicker(!picker)}
                  >
                    {context?.scope === "job"
                      ? t("Select questions", "اختيار الأسئلة")
                      : t("Add from Question Bank", "إضافة من بنك الأسئلة")}
                  </Button>
                </div>
              </div>
              {picker && (
                <Dialog
                  open
                  title={t("Select questions", "اختيار الأسئلة")}
                  onClose={() => setPicker(false)}
                >
                  <div className="posting-question-picker" ref={bankPanel}>
                    <BankPicker
                      tabbed
                      scope={scope}
                      categories={compatibleCategories}
                      onClose={() => setPicker(false)}
                      onAdd={(rows) => {
                        const next = rows.map((source) =>
                          importQuestion(source),
                        );
                        set({ questions: [...blueprint.questions, ...next] });
                        setOpenQuestion(next[0]?.question_key ?? "");
                        setPicker(false);
                      }}
                    />
                  </div>
                </Dialog>
              )}
              {followUpParent && (
                <Dialog
                  open
                  title={t("Add follow-up question", "إضافة سؤال متابعة")}
                  onClose={() => setFollowUpParent(undefined)}
                >
                  <fieldset className="forms-stack">
                    <legend>
                      {t(
                        "Which answer should show the follow-up?",
                        "أي إجابة تُظهر سؤال المتابعة؟",
                      )}
                    </legend>
                    <p>{questionLabel(followUpParent, t)}</p>
                    <div className="forms-inline">
                      {(followUpParent.question_type === "boolean"
                        ? [
                            { value: true, label: t("Yes", "نعم") },
                            { value: false, label: t("No", "لا") },
                          ]
                        : !choice(followUpParent.question_type)
                          ? [
                              {
                                value: null,
                                label: t("Has an answer", "تمت الإجابة"),
                              },
                            ]
                          : followUpParent.options.map((opt, i) => ({
                              value: opt.option_key,
                              label:
                                t(opt.label_en, opt.label_ar) ||
                                t("Choice", "الخيار") + " " + (i + 1),
                            }))
                      ).map((answer) => (
                        <Button
                          key={String(answer.value)}
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            const result = addFollowUp(
                              blueprint,
                              followUpParent,
                              answer.value,
                            );
                            if (!result) return;
                            setBlueprint(result.blueprint);
                            setFollowUpParent(undefined);
                            focusNewQuestion.current = true;
                            setOpenQuestion(result.child.question_key);
                          }}
                        >
                          {answer.label}
                        </Button>
                      ))}
                    </div>
                  </fieldset>
                </Dialog>
              )}
              {outline.map((row) => {
                const { question, number, depth, siblings, index } = row;
                const open = openQuestion === question.question_key;
                const group = blueprint.groups.find(
                  (g) => g.key === question.visibility_group,
                );
                return (
                  <article
                    key={question.question_key}
                    ref={
                      openQuestion === question.question_key
                        ? editedQuestion
                        : undefined
                    }
                    className={
                      "forms-card forms-question-card" +
                      (open ? " is-open" : "") +
                      (depth ? " is-nested" : "")
                    }
                    style={{
                      marginInlineStart: `min(${Math.min(depth, 4) * 1.2}rem, ${Math.min(depth, 4) * 3}%)`,
                    }}
                  >
                    <div className="forms-between">
                      <button
                        type="button"
                        className="forms-disclosure"
                        aria-expanded={openQuestion === question.question_key}
                        onClick={() =>
                          setOpenQuestion(
                            openQuestion === question.question_key
                              ? ""
                              : question.question_key,
                          )
                        }
                      >
                        <ChevronDown size={16} />
                        <bdi className="forms-question-number">{number}</bdi>
                        {questionLabel(question, t)}
                      </button>
                      <div className="forms-inline">
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={!index}
                          onClick={() =>
                            setBlueprint(moveSibling(blueprint, row, -1))
                          }
                          aria-label={t("Move question up", "نقل السؤال لأعلى")}
                        >
                          <ChevronUp size={16} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={index === siblings.length - 1}
                          onClick={() =>
                            setBlueprint(moveSibling(blueprint, row, 1))
                          }
                          aria-label={t(
                            "Move question down",
                            "نقل السؤال لأسفل",
                          )}
                        >
                          <ChevronDown size={16} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          aria-label={t("Remove question", "إزالة السؤال")}
                          onClick={() => removeQuestion(question)}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </div>
                    {open && (
                      <>
                        {question.visibility_group && (
                          <section className="forms-stack">
                            <FollowUp
                              blueprint={blueprint}
                              question={question}
                              lookups={lookups}
                            />
                            {group && (
                              <details className="forms-trigger-editor">
                                <summary>
                                  {t("Edit trigger", "تعديل شرط الظهور")}
                                </summary>
                                <ConditionGroupFields
                                  group={group}
                                  lookups={lookups}
                                  questions={outline
                                    .filter(
                                      (r) =>
                                        r.number !== number &&
                                        !r.number.startsWith(number + "."),
                                    )
                                    .map((r) => r.question)}
                                  onChange={(next) =>
                                    setBlueprint(
                                      updateTrigger(blueprint, question, next),
                                    )
                                  }
                                />
                              </details>
                            )}
                          </section>
                        )}
                        <QuestionFields
                          question={question}
                          onChange={updateQuestion}
                          lookups={lookups}
                          references={references}
                        />
                        <div className="forms-inline">
                          {!question.visibility_group &&
                            blueprint.questions.length > 1 && (
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                  const key = crypto.randomUUID();
                                  setBlueprint({
                                    ...blueprint,
                                    groups: [
                                      ...blueprint.groups,
                                      {
                                        key,
                                        match_mode: "all",
                                        conditions: [
                                          { source_key: "", operator: "" },
                                        ],
                                      },
                                    ],
                                    questions: blueprint.questions.map((q) =>
                                      q === question
                                        ? { ...q, visibility_group: key }
                                        : q,
                                    ),
                                  });
                                }}
                              >
                                {t(
                                  "Show this question when…",
                                  "إظهار السؤال عندما…",
                                )}
                              </Button>
                            )}
                          {question.visibility_group && (
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() =>
                                updateQuestion({
                                  ...question,
                                  visibility_group: null,
                                })
                              }
                            >
                              {t("Make always visible", "إظهار السؤال دائمًا")}
                            </Button>
                          )}
                          {question.source_template_version_id && (
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={operation.busy || operation.stale}
                              onClick={() => void bankUpdate(question)}
                            >
                              {t("Update from bank", "تحديث من البنك")}
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              setBankSave(question);
                              setBankScope(scope);
                              setBankCategories([]);
                            }}
                          >
                            {t(
                              "Save as new bank question",
                              "حفظ كسؤال جديد في البنك",
                            )}
                          </Button>
                        </div>
                      </>
                    )}
                    {supportsFollowUps(question, lookups) && (
                      <div className="forms-question-footer">
                        <button
                          type="button"
                          className="forms-link"
                          disabled={
                            choice(question.question_type) &&
                            !question.options.length
                          }
                          onClick={() => setFollowUpParent(question)}
                        >
                          <Plus size={14} />
                          {t("Add follow-up question", "إضافة سؤال متابعة")}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
            <EligibilityEditor
              blueprint={blueprint}
              lookups={lookups}
              onChange={setBlueprint}
            />
            {bankSave && (
              <section className="forms-card forms-stack">
                <h3>
                  {t("Save as new bank question", "حفظ كسؤال جديد في البنك")}
                </h3>
                <p>{questionLabel(bankSave, t)}</p>
                <ScopeField
                  value={bankScope}
                  lookups={lookups}
                  onChange={(value) => {
                    setBankScope(value);
                    setBankCategories([]);
                  }}
                />
                <Categories
                  selected={bankCategories}
                  categories={categories}
                  scope={bankScope}
                  onChange={setBankCategories}
                />
                <div className="forms-inline">
                  <Button
                    type="button"
                    disabled={
                      operation.busy ||
                      operation.stale ||
                      !validQuestion(bankSave)
                    }
                    onClick={() =>
                      void operation.run(async () => {
                        const question = {
                          ...bankSave,
                          question_key: crypto.randomUUID(),
                          is_required: false,
                          section_title_en: null,
                          section_title_ar: null,
                          source_template_version_id: null,
                          visibility_group: null,
                        };
                        await formsStore.createQuestion({
                          code: crypto.randomUUID(),
                          usage_scope: bankScope,
                          category_ids: bankCategories,
                          question,
                        });
                        await client.invalidateQueries({
                          queryKey: ["dynamic-forms"],
                        });
                        setBankSave(undefined);
                        setValidation(
                          t(
                            "Question saved as a new bank draft.",
                            "تم حفظ السؤال كمسودة جديدة في البنك.",
                          ),
                        );
                      })
                    }
                  >
                    {t("Save bank draft", "حفظ مسودة في البنك")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setBankSave(undefined)}
                  >
                    {t("Cancel", "إلغاء")}
                  </Button>
                </div>
              </section>
            )}
            {issues.length > 0 && (
              <ul className="forms-error" aria-live="polite">
                {issues.map((issue, index) => (
                  <li key={index}>
                    {issue.question
                      ? questionLabel(issue.question, t) + " · "
                      : ""}
                    {reason[issue.reason]}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {validation && <FormMessage>{validation}</FormMessage>}
          <p className="forms-hint">
            {t(
              "Save your changes to a draft. Publish it when it is ready to use.",
              "احفظ تغييراتك في مسودة. انشرها عندما تصبح جاهزة للاستخدام.",
            )}
          </p>
          <div className="forms-inline forms-editor-actions">
            <Button
              type="submit"
              disabled={
                operation.busy ||
                operation.stale ||
                settingsDirty ||
                (!!record && !contentDirty)
              }
            >
              {t("Save draft", "حفظ المسودة")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPreview(true)}
            >
              {t("Preview form", "معاينة النموذج")}
            </Button>
          </div>
        </form>
      )}
      {!editable && context && (
        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPreview(true)}
          >
            {t("Preview form", "معاينة النموذج")}
          </Button>
        </div>
      )}
      {record && !context && editable && (
        <div>
          <Button
            type="button"
            variant="secondary"
            disabled={
              contentDirty || settingsDirty || operation.busy || operation.stale
            }
            onClick={() => setSettingsOpen(!settingsOpen)}
          >
            {settingsOpen
              ? t("Close library settings", "إغلاق إعدادات المكتبة")
              : t("Library settings", "إعدادات المكتبة")}
          </Button>
        </div>
      )}
      {record && !context && settingsOpen && (
        <section className="forms-card forms-stack">
          <h2>{t("Library settings", "إعدادات المكتبة")}</h2>
          {!editable && (
            <p className="forms-hint">
              {t(
                "Library settings apply to the form across versions.",
                "تنطبق إعدادات المكتبة على جميع نسخ النموذج.",
              )}
            </p>
          )}
          <LibrarySettings settings={settings} onChange={setSettings} />
          <Check
            label={t("Active form", "نموذج نشط")}
            checked={settings.is_active}
            onChange={(is_active) => setSettings({ ...settings, is_active })}
          />
          <div className="forms-inline">
            <Button
              type="button"
              variant="secondary"
              disabled={
                !settingsDirty ||
                operation.busy ||
                operation.stale ||
                (settings.is_reusable &&
                  (!settings.name_en?.trim() || !settings.name_ar?.trim()))
              }
              onClick={() =>
                void operation.run(async () => {
                  await formsStore.formSettings(record.id, settings);
                  onUpdate(await formsStore.form(record.version_id));
                })
              }
            >
              {t("Save library settings", "حفظ إعدادات المكتبة")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSettings(record.settings);
                if (editable) setSettingsOpen(false);
                else onClose();
              }}
              disabled={operation.busy}
            >
              {t("Cancel", "إلغاء")}
            </Button>
          </div>
        </section>
      )}
    </EditorShell>
  );
}
function LibrarySettings({
  settings,
  onChange,
}: {
  settings: FormDetail["settings"];
  onChange: (value: FormDetail["settings"]) => void;
}) {
  const t = useFormsText();
  return (
    <>
      <Check
        label={t(
          "Reusable in Form Library",
          "قابل لإعادة الاستخدام في مكتبة النماذج",
        )}
        checked={settings.is_reusable}
        onChange={(is_reusable) => onChange({ ...settings, is_reusable })}
      />
      {settings.is_reusable && (
        <Bilingual
          label={["Library name", "الاسم في المكتبة"]}
          en={settings.name_en}
          ar={settings.name_ar}
          onEn={(name_en) => onChange({ ...settings, name_en })}
          onAr={(name_ar) => onChange({ ...settings, name_ar })}
        />
      )}
    </>
  );
}
export function VersionBar({
  record,
  lookups,
  busy,
  onAction,
  customPublish,
  blockPublish,
  actionsOnly = false,
}: {
  record: BankDetail | FormDetail;
  lookups: Lookups;
  busy: boolean;
  onAction: (action: "publish" | "retire") => void;
  customPublish?: () => void;
  blockPublish?: boolean;
  actionsOnly?: boolean;
}) {
  const t = useFormsText();
  const { publish: canPublish } = useFormsAccess();
  const state = lookups.version_statuses.find(
    (row) => row.code === record.status,
  );
  return (
    <div className={actionsOnly ? undefined : "forms-between"}>
      {!actionsOnly && (
        <span className="forms-badge">
          {t("Version", "النسخة")} {record.version_number}
          {state && " · " + t(state.name_en, state.name_ar)}
        </span>
      )}
      <div className={actionsOnly ? "forms-action-list" : "forms-inline"}>
        {canPublish && record.status === "draft" && (
          <Button
            type="button"
            disabled={busy || blockPublish}
            onClick={customPublish ?? (() => onAction("publish"))}
          >
            {customPublish
              ? t("Publish and attach", "نشر وإرفاق")
              : t("Publish", "نشر")}
          </Button>
        )}
        {canPublish && record.status === "published" && (
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    t(
                      "Retire this published version?",
                      "هل تريد إيقاف هذه النسخة المنشورة؟",
                    ),
                  )
                )
                  onAction("retire");
              }}
            >
              {t("Retire", "إيقاف")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
function EditorShell({
  heading,
  backLabel,
  onClose,
  children,
  headerActions,
  dialog = false,
  operation,
  reload,
}: {
  heading: string;
  backLabel?: string;
  onClose: () => void;
  children: ReactNode;
  headerActions?: ReactNode;
  dialog?: boolean;
  operation: ReturnType<typeof useFormsOperation>;
  reload?: () => Promise<void>;
}) {
  const t = useFormsText();
  const content = (
    <>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      {operation.stale && reload && (
        <div>
          <Button
            type="button"
            variant="secondary"
            disabled={operation.busy}
            onClick={() => {
              if (
                window.confirm(
                  t(
                    "Reload and discard unsaved changes?",
                    "هل تريد إعادة التحميل وتجاهل التغييرات غير المحفوظة؟",
                  ),
                )
              )
                void operation.run(reload, true);
            }}
          >
            {t("Reload latest version", "إعادة تحميل أحدث نسخة")}
          </Button>
        </div>
      )}
      {children}
    </>
  );
  if (dialog)
    return (
      <Dialog
        open
        title={heading}
        onClose={onClose}
        dismissible={!operation.busy}
        actions={headerActions}
      >
        <div className="forms-stack forms-question-dialog">{content}</div>
      </Dialog>
    );
  return (
    <section className="forms-workspace forms-stack">
      <div className="forms-between">
        <h1>{heading}</h1>
        <div className="forms-inline">
          {headerActions}
          <Button
            type="button"
            variant="secondary"
            disabled={operation.busy}
            onClick={onClose}
          >
            {backLabel ?? t("Back to list", "العودة إلى القائمة")}
          </Button>
        </div>
      </div>
      {content}
    </section>
  );
}

export function useEditorResources(loadReferences = true) {
  const lookups = useQuery({
    enabled: true,
    queryKey: ["dynamic-forms", "lookups"],
    queryFn: formsStore.lookups,
  });
  const categories = useQuery({
    enabled: true,
    queryKey: ["dynamic-forms", "categories"],
    queryFn: () => formsStore.categories(),
  });
  const references = useQuery({
    enabled: loadReferences,
    queryKey: ["dynamic-forms", "references"],
    queryFn: formsStore.references,
  });
  return { lookups, categories, references };
}

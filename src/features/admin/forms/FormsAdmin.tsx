import { useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ellipsis, Plus, Search } from "lucide-react";
import { Button } from "../../../components/ui/primitives";
import {
  bankDirectory,
  findDraftVersion,
  latestRecords,
  matches,
  pageOf,
  uncategorized,
} from "./directories";
import { useFormsAccess } from "./access";
import { Pager } from "./BankPicker";
import { CategoryEditor, CategoryQuestionsPicker } from "./CategoryEditor";
import {
  DefinitionEditor,
  DeleteDraftButton,
  QuestionEditor,
  useEditorResources,
  useFormsOperation,
  VersionBar,
  type FormEditorStart,
} from "./Editors";
import { FollowUp } from "./FollowUp";
import { FormPreviewScreen, QuestionPreview } from "./FormPreview";
import { QuestionDetails, QuestionFacts } from "./QuestionDetails";
import { questionLabel } from "./RulesEditor";
import { Dropdown, FormMessage, useFormsText, useName } from "./fields";
import type {
  BankDetail,
  Category,
  Filters,
  FormDetail,
  Lookups,
  Question,
  Scope,
} from "./model";
import { questionOutline, supportsFollowUps } from "./placements";
import { ruleIssues } from "./rules";
import { formsStore, previewAnswers } from "./store";
import "./forms.css";

export const formViews = [
  ["questions", ["Question Bank", "بنك الأسئلة"]],
  ["forms", ["Forms", "النماذج"]],
] as const;
type View = (typeof formViews)[number][0];
export function formsView(value: string | null): View {
  return value === "questions" || value === "categories"
    ? "questions"
    : "forms";
}
type Editor =
  | { kind: "form"; start?: FormEditorStart }
  | { kind: "question"; settingsOnly?: boolean }
  | { kind: "category"; record?: Category };

type DirectoryProps = { view: View; initiallyUncategorized: boolean };

export function FormsAdmin(props: DirectoryProps) {
  const access = useFormsAccess();
  const t = useFormsText();
  if (access.loading)
    return <FormMessage>{t("Loading…", "جارٍ التحميل…")}</FormMessage>;
  if (access.error)
    return (
      <FormMessage error>
        {t("Unable to load permissions.", "تعذّر تحميل الصلاحيات.")}
      </FormMessage>
    );
  if (!access.manage)
    return (
      <FormMessage>
        {t(
          "Form management access is required.",
          "تحتاج إلى صلاحية إدارة النماذج.",
        )}
      </FormMessage>
    );
  return <AuthoringDirectory {...props} />;
}
function AuthoringDirectory({ view, initiallyUncategorized }: DirectoryProps) {
  const t = useFormsText();
  const name = useName();
  const client = useQueryClient();
  const [editor, setEditor] = useState<Editor>();
  const [form, setForm] = useState<FormDetail>();
  const [question, setQuestion] = useState<BankDetail>();
  const [category, setCategory] = useState(
    initiallyUncategorized ? uncategorized : "",
  );
  const [adding, setAdding] = useState(false);
  const [q, setSearch] = useState("");
  const [scope, setScope] = useState<Scope | "">("");
  const [status, setStatus] = useState<Filters["status"]>();
  const [library, setLibrary] = useState(false);
  const [allQuestions, setAllQuestions] = useState(false);
  const [page, setPage] = useState(1);
  const operation = useFormsOperation();
  const resources = useEditorResources(
    editor?.kind === "form" || editor?.kind === "question",
  );
  const lookups = resources.lookups.data;
  const categories = resources.categories.data ?? [];
  const selectedCategory = categories.find((item) => item.id === category);
  const isBank = view === "questions";
  const isCategory = isBank && !!category;
  const showQuestions = isBank && (isCategory || allQuestions);
  const forms = useQuery({
    enabled: !isBank && !form && !editor,
    queryKey: ["dynamic-forms", "forms", scope, library],
    queryFn: () =>
      latestRecords(formsStore.forms, {
        scope: scope === "both" ? undefined : scope || undefined,
        library: library || undefined,
      }),
    select: (rows) =>
      pageOf(
        rows.filter(
          (row) =>
            (scope !== "both" || row.usage_scope === "both") &&
            (!status || row.status === status) &&
            matches(q, row.name_en, row.name_ar, row.title_en, row.title_ar),
        ),
        page,
        12,
      ),
  });
  const questions = useQuery({
    enabled: showQuestions && !editor && !question,
    queryKey: ["dynamic-forms", "question-directory", category, scope],
    queryFn: () => bankDirectory(category, scope || undefined),
    select: (rows) =>
      pageOf(
        rows.filter(
          (row) =>
            (!status || row.status === status) &&
            matches(q, row.text_en, row.text_ar),
        ),
        page,
        12,
      ),
  });
  const closeEditor = () => setEditor(undefined);
  const invalidate = () =>
    void client.invalidateQueries({ queryKey: ["dynamic-forms"] });

  function openCategory(id: string) {
    setCategory(id);
    setSearch("");
    setScope("");
    setStatus(undefined);
    setPage(1);
    setAdding(false);
  }
  function deleteForm() {
    setForm(undefined);
    closeEditor();
    invalidate();
  }
  function updateForm(record: FormDetail) {
    setForm(record);
    closeEditor();
    invalidate();
  }
  if (editor && (resources.lookups.isError || resources.categories.isError))
    return (
      <section className="forms-workspace forms-stack">
        <FormMessage error>
          {t("Unable to load editor settings.", "تعذّر تحميل إعدادات المحرر.")}
        </FormMessage>
        <div>
          <Button type="button" variant="secondary" onClick={closeEditor}>
            {t("Back", "رجوع")}
          </Button>
        </div>
      </section>
    );
  if (editor && (!lookups || !resources.categories.data))
    return (
      <FormMessage>
        {t("Loading editor settings…", "جارٍ تحميل إعدادات المحرر…")}
      </FormMessage>
    );
  if (editor?.kind === "category" && lookups)
    return (
      <CategoryEditor
        record={editor.record}
        lookups={lookups}
        categories={categories}
        onClose={closeEditor}
        onSaved={(record, continueAdding) => {
          client.setQueryData<Category[]>(
            ["dynamic-forms", "categories"],
            (previous = []) =>
              previous.some((item) => item.id === record.id)
                ? previous.map((item) =>
                    item.id === record.id ? record : item,
                  )
                : [...previous, record],
          );
          invalidate();
          setAllQuestions(false);
          openCategory(record.id);
          if (!continueAdding) closeEditor();
        }}
      />
    );
  function updateQuestion(record: BankDetail, keepOpen = false) {
    setQuestion(record);
    if (!keepOpen) closeEditor();
    invalidate();
  }
  function deleteQuestion() {
    setQuestion(undefined);
    closeEditor();
    invalidate();
  }
  if (editor?.kind === "question" && lookups)
    return (
      <QuestionEditor
        record={question}
        settingsOnly={editor.settingsOnly}
        categories={categories}
        lookups={lookups}
        references={resources.references.data}
        defaultCategory={selectedCategory?.id}
        onClose={closeEditor}
        onUpdate={updateQuestion}
        onDeleted={deleteQuestion}
      />
    );
  if (question && lookups)
    return (
      <QuestionDetails
        key={question.version_id}
        record={question}
        categories={categories}
        lookups={lookups}
        onBack={() => setQuestion(undefined)}
        onEdit={(settingsOnly, draft) => {
          if (draft) setQuestion(draft);
          setEditor({ kind: "question", settingsOnly });
        }}
        onUpdate={updateQuestion}
        onDeleted={deleteQuestion}
      />
    );
  if (editor?.kind === "form" && lookups)
    return (
      <DefinitionEditor
        record={form}
        start={editor.start}
        categories={categories}
        lookups={lookups}
        references={resources.references.data}
        onClose={closeEditor}
        onUpdate={updateForm}
        onDeleted={deleteForm}
      />
    );
  if (form && lookups)
    return (
      <FormDetailScreen
        key={form.version_id}
        form={form}
        lookups={lookups}
        onBack={() => setForm(undefined)}
        onEdit={(start, draft) => {
          if (draft) setForm(draft);
          setEditor({ kind: "form", start });
        }}
        onUpdate={updateForm}
        onDeleted={deleteForm}
      />
    );

  const categoryName =
    category === uncategorized
      ? t("Uncategorized", "غير مصنف")
      : selectedCategory
        ? name(selectedCategory)
        : "";
  const categoryRows = categories.filter((row) =>
    matches(q, row.name_en, row.name_ar),
  );
  const labelFor = (
    choices: Lookups[keyof Lookups] | undefined,
    code: string | undefined,
  ) => {
    const item = choices?.find((choice) => choice.code === code);
    return item ? name(item) : "—";
  };
  const showUncategorized = matches(q, "Uncategorized", "غير مصنف");
  return (
    <section className="forms-workspace forms-stack">
      {isCategory && (
        <Breadcrumb
          root={t("Question Bank", "بنك الأسئلة")}
          current={categoryName}
          onBack={() => openCategory("")}
        />
      )}
      <div className="forms-between">
        <h1>
          {isCategory
            ? categoryName
            : isBank
              ? t("Question Bank", "بنك الأسئلة")
              : t("Forms", "النماذج")}
        </h1>
        <div className="forms-inline">
          {isBank ? (
            <>
              {!isCategory && !allQuestions && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEditor({ kind: "category" })}
                >
                  {t("Add category", "إضافة فئة")}
                </Button>
              )}
              {selectedCategory && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setEditor({ kind: "category", record: selectedCategory })
                    }
                  >
                    {t("Edit category", "تعديل الفئة")}
                  </Button>
                  {selectedCategory.is_active && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setAdding(!adding)}
                      aria-expanded={adding}
                    >
                      {t("Add", "إضافة")}
                    </Button>
                  )}
                </>
              )}
              {!selectedCategory && (
                <Button
                  type="button"
                  onClick={() => setEditor({ kind: "question" })}
                >
                  <Plus size={16} />
                  {t("New question", "سؤال جديد")}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button type="button" onClick={() => setEditor({ kind: "form" })}>
                <Plus size={16} />
                {t("New form", "نموذج جديد")}
              </Button>
            </>
          )}
        </div>
      </div>
      {selectedCategory &&
        t(
          selectedCategory.description_en ?? "",
          selectedCategory.description_ar ?? "",
        ) && (
          <p>
            {t(
              selectedCategory.description_en ?? "",
              selectedCategory.description_ar ?? "",
            )}
          </p>
        )}
      {adding && selectedCategory && lookups && (
        <CategoryQuestionsPicker
          category={selectedCategory}
          lookups={lookups}
          categories={categories}
          onClose={() => setAdding(false)}
        />
      )}
      {!isCategory && (
        <div
          className="forms-tabs"
          role="group"
          aria-label={
            isBank
              ? t("Question Bank", "بنك الأسئلة")
              : t("Form list", "قائمة النماذج")
          }
        >
          {(isBank
            ? [t("Categories", "الفئات"), t("All Questions", "كل الأسئلة")]
            : [t("All forms", "كل النماذج"), t("Form Library", "مكتبة النماذج")]
          ).map((label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={
                isBank
                  ? allQuestions === (index === 1)
                  : library === (index === 1)
              }
              onClick={() => {
                openCategory("");
                if (isBank) setAllQuestions(index === 1);
                else setLibrary(index === 1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="forms-filters">
        <label className="forms-field">
          <span>
            {isBank && !showQuestions
              ? t("Search categories", "بحث في الفئات")
              : t("Search", "بحث")}
          </span>
          <div className="forms-search">
            <Search size={16} />
            <input
              type="search"
              value={q}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </label>
        {(!isBank || showQuestions) && (
          <>
            <Dropdown
              label={t("Usage", "الاستخدام")}
              empty={t("All uses", "كل الاستخدامات")}
              value={scope}
              items={(lookups?.usage_scopes ?? []).map((row) => ({
                value: row.code as Scope,
                label: name(row),
              }))}
              onChange={(value) => {
                setScope(value);
                setPage(1);
              }}
            />
            <Dropdown
              label={t("Status", "الحالة")}
              empty={t("All statuses", "كل الحالات")}
              value={status ?? ""}
              items={(lookups?.version_statuses ?? []).map((row) => ({
                value: row.code as NonNullable<Filters["status"]>,
                label: name(row),
              }))}
              onChange={(value) => {
                setStatus(value || undefined);
                setPage(1);
              }}
            />
          </>
        )}
      </div>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      {resources.lookups.isError && (
        <FormMessage error>
          {t("Unable to load form lookups.", "تعذّر تحميل خيارات النماذج.")}
        </FormMessage>
      )}
      {isBank && !showQuestions && (
        <>
          <DirectoryStatus
            pending={resources.categories.isPending}
            error={resources.categories.isError}
            empty={!showUncategorized && !categoryRows.length}
          />
          {(categoryRows.length > 0 || showUncategorized) && (
            <DirectoryTable
              headers={[
                t("Category", "الفئة"),
                t("Usage", "الاستخدام"),
                t("Status", "الحالة"),
              ]}
            >
              {categoryRows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <DirectoryLink
                      onClick={() => openCategory(row.id)}
                      secondary={t(row.name_ar, row.name_en)}
                    >
                      {name(row)}
                    </DirectoryLink>
                  </td>
                  <td>{labelFor(lookups?.usage_scopes, row.usage_scope)}</td>
                  <td>
                    {row.is_active
                      ? t("Active", "نشطة")
                      : t("Inactive", "غير نشطة")}
                  </td>
                </tr>
              ))}
              {showUncategorized && (
                <tr>
                  <td>
                    <DirectoryLink onClick={() => openCategory(uncategorized)}>
                      {t("Uncategorized", "غير مصنف")}
                    </DirectoryLink>
                  </td>
                  <td>{t("Roles and jobs", "الأدوار والوظائف")}</td>
                  <td>{t("Built-in", "افتراضية")}</td>
                </tr>
              )}
            </DirectoryTable>
          )}
        </>
      )}
      {showQuestions && (
        <>
          <DirectoryStatus
            pending={questions.isPending}
            error={questions.isError}
            empty={questions.data?.items.length === 0}
          />
          {!!questions.data?.items.length && (
            <DirectoryTable
              headers={[
                t("Question", "السؤال"),
                t("Answer format", "نوع الإجابة"),
                t("Usage", "الاستخدام"),
                t("Version", "النسخة"),
                t("Status", "الحالة"),
              ]}
            >
              {questions.data.items.map((row) => (
                <tr key={row.version_id}>
                  <td>
                    <DirectoryLink
                      disabled={operation.busy}
                      secondary={t(row.text_ar, row.text_en)}
                      onClick={() =>
                        void operation.run(async () =>
                          setQuestion(
                            await formsStore.question(row.version_id),
                          ),
                        )
                      }
                    >
                      {t(row.text_en, row.text_ar)}
                    </DirectoryLink>
                  </td>
                  <td>
                    {labelFor(lookups?.answer_formats, row.question_type)}
                  </td>
                  <td>{labelFor(lookups?.usage_scopes, row.usage_scope)}</td>
                  <td>{row.version_number}</td>
                  <td>
                    <span className="forms-badge">
                      {labelFor(lookups?.version_statuses, row.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </DirectoryTable>
          )}
          {questions.data && (
            <Pager
              page={page}
              size={questions.data.page_size}
              total={questions.data.total}
              onChange={setPage}
            />
          )}
        </>
      )}
      {!isBank && (
        <>
          <DirectoryStatus
            pending={forms.isPending}
            error={forms.isError}
            empty={forms.data?.items.length === 0}
          />
          {!!forms.data?.items.length && (
            <DirectoryTable
              headers={[
                t("Form", "النموذج"),
                t("Usage", "الاستخدام"),
                t("Version", "النسخة"),
                t("Status", "الحالة"),
              ]}
            >
              {forms.data.items.map((row) => (
                <tr key={row.version_id}>
                  <td>
                    <DirectoryLink
                      disabled={operation.busy}
                      secondary={t(
                        row.name_ar ?? row.title_ar ?? "",
                        row.name_en ?? row.title_en ?? "",
                      )}
                      onClick={() =>
                        void operation.run(async () =>
                          setForm(await formsStore.form(row.version_id)),
                        )
                      }
                    >
                      {name(row) || t("Untitled form", "نموذج بلا عنوان")}
                    </DirectoryLink>
                  </td>
                  <td>{labelFor(lookups?.usage_scopes, row.usage_scope)}</td>
                  <td>{row.version_number}</td>
                  <td>
                    <span className="forms-badge">
                      {labelFor(lookups?.version_statuses, row.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </DirectoryTable>
          )}
          {forms.data && (
            <Pager
              page={page}
              size={forms.data.page_size}
              total={forms.data.total}
              onChange={setPage}
            />
          )}
        </>
      )}
    </section>
  );
}

function FormDetailScreen({
  form,
  lookups,
  onBack,
  onEdit,
  onUpdate,
  onDeleted,
}: {
  form: FormDetail;
  lookups: Lookups;
  onBack: () => void;
  onEdit: (start?: FormEditorStart, draft?: FormDetail) => void;
  onUpdate: (updated: FormDetail) => void;
  onDeleted: () => void;
}) {
  const t = useFormsText();
  const name = useName();
  const operation = useFormsOperation();
  const [preview, setPreview] = useState(false);
  const actionMenu = useRef<HTMLDetailsElement>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<Question>();
  const title =
    name({
      ...form,
      ...form.settings,
      title_en: form.blueprint.title_en,
      title_ar: form.blueprint.title_ar,
    }) || t("Untitled form", "نموذج بلا عنوان");
  const instructions = t(
    form.blueprint.instructions_en ?? "",
    form.blueprint.instructions_ar ?? "",
  );
  const questions = form.blueprint.questions;
  const usage = lookups.usage_scopes.find(
    (option) => option.code === form.usage_scope,
  );
  const draft = form.status === "draft";
  const disabled = operation.busy || operation.stale;
  const status = lookups.version_statuses.find(
    (item) => item.code === form.status,
  );
  function editForm(start?: FormEditorStart) {
    if (form.status !== "published") {
      onEdit(start);
      return;
    }
    void operation.run(async () => {
      const draft = await findDraftVersion(formsStore.forms, form.id);
      onEdit(start, draft ? await formsStore.form(draft) : undefined);
    });
  }
  function dismissActions() {
    if (actionMenu.current) actionMenu.current.open = false;
  }
  if (preview)
    return (
      <FormPreviewScreen
        blueprint={form.blueprint}
        lookups={lookups}
        sampleAnswers={previewAnswers(form.version_id)}
        onBack={() => setPreview(false)}
      />
    );
  if (selectedQuestion)
    return (
      <section className="forms-workspace forms-stack">
        <Breadcrumb
          root={title}
          current={questionLabel(selectedQuestion, t)}
          onBack={() => setSelectedQuestion(undefined)}
        />
        <div className="forms-between">
          <h1>{questionLabel(selectedQuestion, t)}</h1>
          {(draft || form.status === "published") && (
            <Button
              type="button"
              disabled={disabled}
              onClick={() =>
                editForm({
                  kind: "question",
                  key: selectedQuestion.question_key,
                })
              }
            >
              {t("Edit question", "تعديل السؤال")}
            </Button>
          )}
        </div>
        <FollowUp
          blueprint={form.blueprint}
          question={selectedQuestion}
          lookups={lookups}
        />
        {operation.error && <FormMessage error>{operation.error}</FormMessage>}
        <QuestionFacts question={selectedQuestion} lookups={lookups} />
        <QuestionPreview question={selectedQuestion} />
        {(draft || form.status === "published") &&
          supportsFollowUps(selectedQuestion, lookups) && (
            <div>
              <Button
                type="button"
                variant="secondary"
                disabled={
                  disabled ||
                  (["single_select", "multi_select"].includes(
                    selectedQuestion.question_type,
                  ) &&
                    !selectedQuestion.options.length)
                }
                onClick={() =>
                  editForm({
                    kind: "follow-up",
                    key: selectedQuestion.question_key,
                  })
                }
              >
                <Plus size={16} />
                {t("Add follow-up question", "إضافة سؤال متابعة")}
              </Button>
            </div>
          )}
      </section>
    );
  return (
    <section className="forms-workspace forms-stack">
      <Breadcrumb
        root={t("Forms", "النماذج")}
        current={title}
        onBack={onBack}
      />
      <div className="forms-between forms-heading">
        <div className="forms-heading-title">
          <h1>{title}</h1>
          <span className="forms-badge">
            {t("Version", "النسخة")} {form.version_number}
            {status && " · " + name(status)}
          </span>
        </div>
        <div className="forms-inline forms-heading-actions">
          <button
            className="forms-link"
            type="button"
            onClick={() => setPreview(true)}
          >
            {t("Preview form", "معاينة النموذج")}
          </button>
          <Button type="button" disabled={disabled} onClick={() => editForm()}>
            {t("Edit form", "تعديل النموذج")}
          </Button>
          {(draft || form.status === "published") && (
            <details
              ref={actionMenu}
              className="forms-action-menu"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  dismissActions();
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  dismissActions();
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary
                aria-label={t("More form actions", "المزيد من إجراءات النموذج")}
              >
                <Ellipsis size={20} aria-hidden="true" />
              </summary>
              <div className="forms-action-panel">
                <VersionBar
                  record={form}
                  lookups={lookups}
                  actionsOnly
                  busy={disabled}
                  blockPublish={
                    !questions.length ||
                    !!ruleIssues(form.blueprint, lookups).length
                  }
                  onAction={(action) => {
                    dismissActions();
                    void operation.run(async () => {
                      onUpdate(
                        await formsStore.formAction(
                          form.version_id,
                          action,
                          form.row_version,
                        ),
                      );
                    });
                  }}
                />
                <DeleteDraftButton
                  kind="form"
                  record={form}
                  busy={disabled}
                  onDelete={(remove) => {
                    dismissActions();
                    void operation.run(async () => {
                      await remove();
                      onDeleted();
                    });
                  }}
                />
              </div>
            </details>
          )}
        </div>
      </div>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      {operation.stale && (
        <div>
          <Button
            type="button"
            variant="secondary"
            disabled={operation.busy}
            onClick={() =>
              void operation.run(
                async () => onUpdate(await formsStore.form(form.version_id)),
                true,
              )
            }
          >
            {t("Reload latest version", "إعادة تحميل أحدث نسخة")}
          </Button>
        </div>
      )}
      <section className="forms-card forms-stack">
        <h2>{t("Form details", "تفاصيل النموذج")}</h2>
        <dl className="forms-facts">
          {usage && (
            <div>
              <dt>{t("Usage", "الاستخدام")}</dt>
              <dd>{name(usage)}</dd>
            </div>
          )}
          <div>
            <dt>{t("Form Library", "مكتبة النماذج")}</dt>
            <dd>
              {form.settings.is_reusable
                ? t("Reusable", "قابل لإعادة الاستخدام")
                : t("One-off", "خاص")}
            </dd>
          </div>
          {instructions && (
            <div>
              <dt>{t("Instructions for workers", "تعليمات للعاملين")}</dt>
              <dd>
                <bdi>{instructions}</bdi>
              </dd>
            </div>
          )}
        </dl>
      </section>
      {form.blueprint.eligibility.length > 0 && (
        <section className="forms-card forms-stack">
          <h2>{t("Eligibility rules", "قواعد الأهلية")}</h2>
          <dl className="forms-facts">
            {form.blueprint.eligibility.map((rule, i) => {
              const mode = lookups.eligibility_modes.find(
                (item) =>
                  item.code === (rule.is_strict ? "strict" : "preference"),
              );
              return (
                <div key={i}>
                  <dt>{mode && name(mode)}</dt>
                  <dd>{t(rule.failure_message_en, rule.failure_message_ar)}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}
      <div className="forms-between">
        <h2>{t("Questions", "الأسئلة")}</h2>
        {draft && (
          <div className="forms-inline">
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() => onEdit({ kind: "bank" })}
            >
              {t("Add from Question Bank", "إضافة من بنك الأسئلة")}
            </Button>
            <Button
              type="button"
              disabled={disabled}
              onClick={() => onEdit({ kind: "new-question" })}
            >
              <Plus size={16} />
              {t("Add question", "إضافة سؤال")}
            </Button>
          </div>
        )}
      </div>
      {questions.length ? (
        <DirectoryTable
          headers={[
            t("Question", "السؤال"),
            t("Answer format", "نوع الإجابة"),
            t("Required", "مطلوب"),
          ]}
        >
          {questionOutline(form.blueprint).map(({ question, number }) => {
            const format = lookups.answer_formats.find(
              (item) => item.code === question.question_type,
            );
            return (
              <tr key={question.question_key}>
                <td>
                  <DirectoryLink
                    secondary={t(question.text_ar, question.text_en)}
                    onClick={() => setSelectedQuestion(question)}
                  >
                    <bdi className="forms-question-number">{number}</bdi>{" "}
                    {questionLabel(question, t)}
                  </DirectoryLink>
                  <FollowUp
                    blueprint={form.blueprint}
                    question={question}
                    lookups={lookups}
                  />
                </td>
                <td>{format && name(format)}</td>
                <td>
                  {question.is_required
                    ? t("Required", "مطلوب")
                    : t("Optional", "اختياري")}
                </td>
              </tr>
            );
          })}
        </DirectoryTable>
      ) : (
        <FormMessage>
          {t(
            "No questions in this form yet.",
            "لا توجد أسئلة في هذا النموذج بعد.",
          )}
        </FormMessage>
      )}
    </section>
  );
}

function Breadcrumb({
  root,
  current,
  onBack,
}: {
  root: string;
  current: string;
  onBack: () => void;
}) {
  const t = useFormsText();
  return (
    <nav className="tax-path" aria-label={t("Breadcrumb", "مسار التنقل")}>
      <ol>
        <li>
          <button
            type="button"
            className="forms-link tax-back"
            onClick={onBack}
          >
            <ArrowLeft size={16} />
            {root}
          </button>
        </li>
        <li>
          <span aria-current="page">{current}</span>
        </li>
      </ol>
    </nav>
  );
}
function DirectoryTable({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="forms-table-wrap">
      <table className="staff-table forms-directory-table">
        <thead>
          <tr>
            {headers.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function DirectoryLink({
  children,
  secondary,
  onClick,
  disabled,
}: {
  children: ReactNode;
  secondary?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const t = useFormsText();
  return (
    <>
      <button
        className="forms-link"
        type="button"
        onClick={onClick}
        disabled={disabled}
      >
        {children}
      </button>
      {secondary && <p lang={t("ar", "en")}>{secondary}</p>}
    </>
  );
}
function DirectoryStatus({
  pending,
  error,
  empty,
}: {
  pending?: boolean;
  error?: boolean;
  empty?: boolean;
}) {
  const t = useFormsText();
  if (pending)
    return <FormMessage>{t("Loading…", "جارٍ التحميل…")}</FormMessage>;
  if (error)
    return (
      <FormMessage error>
        {t("Unable to load this list.", "تعذّر تحميل هذه القائمة.")}
      </FormMessage>
    );
  if (empty)
    return (
      <FormMessage>
        {t("No matching entries.", "لا توجد نتائج مطابقة.")}
      </FormMessage>
    );
  return null;
}

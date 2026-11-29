import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { Button } from "../../../components/ui/primitives";
import { AttachmentWorkspace } from "./Attachments";
import { findQuestions, Pager, uncategorized } from "./BankPicker";
import { CategoryEditor, CategoryQuestionsPicker } from "./CategoryEditor";
import {
  DefinitionEditor,
  QuestionEditor,
  useEditorResources,
  useFormsOperation,
  VersionBar,
  type FormEditorStart,
} from "./Editors";
import { FormPreview } from "./FormPreview";
import { questionLabel } from "./RulesEditor";
import { Dropdown, FormMessage, useFormsText, useName } from "./fields";
import type {
  BankDetail,
  Category,
  Filters,
  FormDetail,
  Lookups,
  Scope,
} from "./model";
import { ruleIssues } from "./rules";
import { formsStore } from "./store";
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
  | { kind: "question"; record?: BankDetail }
  | { kind: "category"; record?: Category }
  | { kind: "attachments" };

export function FormsAdmin({
  view,
  initiallyUncategorized,
}: {
  view: View;
  initiallyUncategorized: boolean;
}) {
  const t = useFormsText();
  const name = useName();
  const client = useQueryClient();
  const [editor, setEditor] = useState<Editor>();
  const [form, setForm] = useState<FormDetail>();
  const [category, setCategory] = useState(
    initiallyUncategorized ? uncategorized : "",
  );
  const [adding, setAdding] = useState(false);
  const [q, setSearch] = useState("");
  const [scope, setScope] = useState<Scope | "">("");
  const [status, setStatus] = useState<Filters["status"]>();
  const [library, setLibrary] = useState(false);
  const [page, setPage] = useState(1);
  const [editorRevision, setEditorRevision] = useState(0);
  const operation = useFormsOperation();
  const resources = useEditorResources(
    editor?.kind === "form" || editor?.kind === "question",
  );
  const lookups = resources.lookups.data;
  const categories = resources.categories.data ?? [];
  const selectedCategory = categories.find((item) => item.id === category);
  const isBank = view === "questions";
  const isCategory = isBank && !!category;
  const filters: Filters = {
    q: q.trim() || undefined,
    scope: scope || undefined,
    status,
    page,
    page_size: 12,
  };
  const forms = useQuery({
    enabled: !isBank && !form && !editor,
    queryKey: ["dynamic-forms", "forms", filters, library],
    queryFn: () =>
      formsStore.forms({ ...filters, ...(library && { library: true }) }),
  });
  const questions = useQuery({
    enabled: isCategory && !editor,
    queryKey: ["dynamic-forms", "questions", filters, category],
    queryFn: () => findQuestions(filters, category),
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
  function addInCategory(category: Category) {
    openCategory(category.id);
    setEditor({ kind: "question" });
  }
  function updateForm(record: FormDetail) {
    setForm(record);
    closeEditor();
    invalidate();
  }
  if (editor?.kind === "attachments")
    return <AttachmentWorkspace onClose={closeEditor} />;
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
        onNewQuestion={addInCategory}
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
          openCategory(record.id);
          if (!continueAdding) closeEditor();
        }}
      />
    );
  if (editor?.kind === "question" && lookups)
    return (
      <QuestionEditor
        key={
          editor.record
            ? editor.record.version_id + ":" + editorRevision
            : "new"
        }
        record={editor.record}
        categories={categories}
        lookups={lookups}
        references={resources.references.data}
        defaultCategory={selectedCategory?.id}
        onClose={closeEditor}
        onUpdate={(record) => {
          setEditor({ kind: "question", record });
          setEditorRevision((revision) => revision + 1);
          invalidate();
        }}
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
      />
    );
  if (form && lookups)
    return (
      <FormDetailScreen
        key={form.version_id}
        form={form}
        lookups={lookups}
        onBack={() => setForm(undefined)}
        onEdit={(start) => setEditor({ kind: "form", start })}
        onUpdate={updateForm}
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
    code: string,
  ) => {
    const item = choices?.find((choice) => choice.code === code);
    return item ? name(item) : "";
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
              {!isCategory && (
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
                      {t("Add existing questions", "إضافة أسئلة موجودة")}
                    </Button>
                  )}
                </>
              )}
              <Button
                type="button"
                onClick={() => setEditor({ kind: "question" })}
              >
                <Plus size={16} />
                {t("New question", "سؤال جديد")}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditor({ kind: "attachments" })}
              >
                {t("Manage attachments", "إدارة الإرفاقات")}
              </Button>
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
      {adding && selectedCategory && (
        <CategoryQuestionsPicker
          category={selectedCategory}
          categories={categories}
          onClose={() => setAdding(false)}
        />
      )}
      {!isBank && (
        <div
          className="forms-tabs"
          aria-label={t("Form list", "قائمة النماذج")}
        >
          <button
            type="button"
            aria-pressed={!library}
            onClick={() => {
              setLibrary(false);
              setPage(1);
            }}
          >
            {t("All forms", "كل النماذج")}
          </button>
          <button
            type="button"
            aria-pressed={library}
            onClick={() => {
              setLibrary(true);
              setPage(1);
            }}
          >
            {t("Form Library", "مكتبة النماذج")}
          </button>
        </div>
      )}
      <div className="forms-filters">
        <label className="forms-field">
          <span>
            {isBank && !isCategory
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
        {(!isBank || isCategory) && (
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
      {isBank && !isCategory && (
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
      {isCategory && (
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
                          setEditor({
                            kind: "question",
                            record: await formsStore.question(row.version_id),
                          }),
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
}: {
  form: FormDetail;
  lookups: Lookups;
  onBack: () => void;
  onEdit: (start?: FormEditorStart) => void;
  onUpdate: (updated: FormDetail) => void;
}) {
  const t = useFormsText();
  const name = useName();
  const operation = useFormsOperation();
  const [preview, setPreview] = useState(false);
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
  const draft = form.status === "draft";
  const disabled = operation.busy || operation.stale;
  return (
    <section className="forms-workspace forms-stack">
      <Breadcrumb
        root={t("Forms", "النماذج")}
        current={title}
        onBack={onBack}
      />
      <div className="forms-between">
        <h1>{title}</h1>
        <div className="forms-inline">
          <Button
            type="button"
            variant="secondary"
            aria-expanded={preview}
            onClick={() => setPreview(!preview)}
          >
            {t("Preview", "معاينة")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={() => onEdit()}
          >
            {draft
              ? t("Edit form", "تعديل النموذج")
              : t("Form settings", "إعدادات النموذج")}
          </Button>
        </div>
      </div>
      <VersionBar
        record={form}
        lookups={lookups}
        busy={disabled}
        blockPublish={
          !questions.length || !!ruleIssues(form.blueprint, lookups).length
        }
        onAction={(action) =>
          void operation.run(async () =>
            onUpdate(
              await formsStore.formAction(
                form.version_id,
                action,
                form.row_version,
              ),
            ),
          )
        }
      />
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
      {instructions && <p>{instructions}</p>}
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
          {questions.map((question) => {
            const format = lookups.answer_formats.find(
              (item) => item.code === question.question_type,
            );
            return (
              <tr key={question.question_key}>
                <td>
                  {draft ? (
                    <DirectoryLink
                      disabled={disabled}
                      secondary={t(question.text_ar, question.text_en)}
                      onClick={() =>
                        onEdit({ kind: "question", key: question.question_key })
                      }
                    >
                      {questionLabel(question, t)}
                    </DirectoryLink>
                  ) : (
                    <>
                      <strong>{questionLabel(question, t)}</strong>
                      <p lang={t("ar", "en")}>
                        {t(question.text_ar, question.text_en)}
                      </p>
                    </>
                  )}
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
      {preview && <FormPreview blueprint={form.blueprint} />}
    </section>
  );
}

function matches(q: string, ...labels: string[]) {
  const term = q.trim().toLocaleLowerCase();
  return (
    !term || labels.some((label) => label.toLocaleLowerCase().includes(term))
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

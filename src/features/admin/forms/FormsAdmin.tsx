import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { Button } from "../../../components/ui/primitives";
import { AttachmentWorkspace } from "./Attachments";
import {
  CategoryFilter,
  findQuestions,
  Pager,
  uncategorized,
} from "./BankPicker";
import {
  DefinitionEditor,
  QuestionEditor,
  useEditorResources,
  useFormsOperation,
} from "./Editors";
import {
  Bilingual,
  Check,
  Dropdown,
  FormMessage,
  useFormsText,
  useName,
} from "./fields";
import type {
  BankDetail,
  BankRow,
  Category,
  Filters,
  FormDetail,
  Scope,
} from "./model";
import { formsStore } from "./store";
import "./forms.css";

export const formViews = [
  ["forms", ["Forms", "النماذج"]],
  ["questions", ["Question Bank", "بنك الأسئلة"]],
  ["categories", ["Question Categories", "فئات الأسئلة"]],
] as const;
type View = (typeof formViews)[number][0];
export function formsView(value: string | null): View {
  return formViews.find(([key]) => key === value)?.[0] ?? "forms";
}
type Editor =
  | { kind: "form"; record?: FormDetail }
  | { kind: "question"; record?: BankDetail }
  | { kind: "category"; record?: Category }
  | { kind: "attachments" };

export function FormsAdmin({
  view,
  onView,
  initiallyUncategorized,
}: {
  view: View;
  onView: (view: View) => void;
  initiallyUncategorized: boolean;
}) {
  const t = useFormsText();
  const name = useName();
  const client = useQueryClient();
  const [editor, setEditor] = useState<Editor>();
  const [q, setSearch] = useState("");
  const [scope, setScope] = useState<Scope | "">("");
  const [status, setStatus] = useState<Filters["status"]>();
  const [category, setCategory] = useState(
    initiallyUncategorized ? uncategorized : "",
  );
  const [library, setLibrary] = useState(false);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const operation = useFormsOperation();
  const resources = useEditorResources(
    editor?.kind === "form" || editor?.kind === "question",
  );
  const lookups = resources.lookups.data;
  const categories = resources.categories.data ?? [];
  const filters: Filters = {
    q: q.trim() || undefined,
    scope: scope || undefined,
    status,
    page,
    page_size: 12,
  };
  const forms = useQuery({
    enabled: view === "forms" && !editor,
    queryKey: ["dynamic-forms", "forms", filters, library],
    queryFn: () =>
      formsStore.forms({ ...filters, ...(library && { library: true }) }),
  });
  const questions = useQuery({
    enabled: view === "questions" && !editor,
    queryKey: ["dynamic-forms", "questions", filters, category],
    queryFn: () => findQuestions(filters, category),
  });
  const close = () => setEditor(undefined);
  const invalidate = () =>
    void client.invalidateQueries({ queryKey: ["dynamic-forms"] });
  const editorKey =
    editor && "record" in editor && editor.record
      ? ("version_id" in editor.record
          ? editor.record.version_id +
            ":" +
            editor.record.row_version +
            ":" +
            editor.record.settings.row_version
          : editor.record.id) +
        ":" +
        reload
      : "new";
  if (editor?.kind === "attachments")
    return <AttachmentWorkspace onClose={close} />;
  if (editor && (resources.lookups.isError || resources.categories.isError))
    return (
      <FormMessage error>
        {t("Unable to load editor settings.", "تعذّر تحميل إعدادات المحرر.")}
      </FormMessage>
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
        onClose={close}
        onSaved={() => {
          invalidate();
          close();
        }}
      />
    );
  if (editor?.kind === "question" && lookups)
    return (
      <QuestionEditor
        key={editorKey}
        record={editor.record}
        categories={categories}
        lookups={lookups}
        references={resources.references.data}
        defaultCategory={
          category && category !== uncategorized ? category : undefined
        }
        onClose={close}
        onUpdate={(record) => {
          setEditor({ kind: "question", record });
          setReload(reload + 1);
          invalidate();
        }}
      />
    );
  if (editor?.kind === "form" && lookups)
    return (
      <DefinitionEditor
        key={editorKey}
        record={editor.record}
        categories={categories}
        lookups={lookups}
        references={resources.references.data}
        onClose={close}
        onUpdate={(record) => {
          setEditor({ kind: "form", record });
          setReload(reload + 1);
          invalidate();
        }}
      />
    );
  const title = formViews.find(([key]) => key === view)?.[1] ?? formViews[0][1];
  const scopeName = (value: Scope) => {
    const label = lookups?.usage_scopes.find((item) => item.code === value);
    return label ? name(label) : "";
  };
  const statusName = (value: string) => {
    const label = lookups?.version_statuses.find((item) => item.code === value);
    return label && name(label);
  };
  const formatName = (value: string) => {
    const label = lookups?.answer_formats.find((item) => item.code === value);
    return label && name(label);
  };
  const categoryRows = categories.filter(
    (entry) =>
      !q.trim() ||
      [entry.name_en, entry.name_ar].some((label) =>
        label.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
      ),
  );
  function openQuestion(row: BankRow) {
    void operation.run(async () =>
      setEditor({
        kind: "question",
        record: await formsStore.question(row.version_id),
      }),
    );
  }
  return (
    <section className="forms-workspace forms-stack">
      <div className="forms-between">
        <h1>{t(title[0], title[1])}</h1>
        <div className="forms-inline">
          {view === "forms" && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditor({ kind: "attachments" })}
            >
              {t("Manage attachments", "إدارة الإرفاقات")}
            </Button>
          )}
          <Button
            type="button"
            onClick={() =>
              setEditor({
                kind:
                  view === "forms"
                    ? "form"
                    : view === "questions"
                      ? "question"
                      : "category",
              })
            }
          >
            <Plus size={16} />
            {view === "forms"
              ? t("New form", "نموذج جديد")
              : view === "questions"
                ? t("New question", "سؤال جديد")
                : t("New category", "فئة جديدة")}
          </Button>
        </div>
      </div>
      {view === "forms" && (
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
          <span>{t("Search", "بحث")}</span>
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
        {view !== "categories" && (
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
        {view === "questions" && (
          <CategoryFilter
            categories={categories}
            value={category}
            onChange={(value) => {
              setCategory(value);
              setPage(1);
            }}
          />
        )}
      </div>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      {resources.lookups.isError && (
        <FormMessage error>
          {t("Unable to load form lookups.", "تعذّر تحميل خيارات النماذج.")}
        </FormMessage>
      )}
      {view === "forms" && (
        <>
          <DirectoryStatus
            pending={forms.isPending}
            error={forms.isError}
            empty={forms.data?.items.length === 0}
          />
          {!!forms.data?.items.length && (
            <div className="forms-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>{t("Form", "النموذج")}</th>
                    <th>{t("Usage", "الاستخدام")}</th>
                    <th>{t("Version", "النسخة")}</th>
                    <th>{t("Status", "الحالة")}</th>
                  </tr>
                </thead>
                <tbody>
                  {forms.data.items.map((row) => (
                    <tr key={row.version_id}>
                      <td>
                        <button
                          className="forms-link"
                          type="button"
                          disabled={operation.busy}
                          onClick={() =>
                            void operation.run(async () =>
                              setEditor({
                                kind: "form",
                                record: await formsStore.form(row.version_id),
                              }),
                            )
                          }
                        >
                          {name(row) || t("Untitled form", "نموذج بلا عنوان")}
                        </button>
                        {row.name_en && row.name_ar && (
                          <p lang={t("ar", "en")}>
                            {t(row.name_ar, row.name_en)}
                          </p>
                        )}
                      </td>
                      <td>{scopeName(row.usage_scope)}</td>
                      <td>{row.version_number}</td>
                      <td>
                        <span className="forms-badge">
                          {statusName(row.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
      {view === "questions" && (
        <>
          <DirectoryStatus
            pending={questions.isPending}
            error={questions.isError}
            empty={questions.data?.items.length === 0}
          />
          {questions.data &&
            (category
              ? [
                  {
                    id: category,
                    label:
                      category === uncategorized
                        ? t("Uncategorized", "غير مصنف")
                        : name(
                            categories.find((item) => item.id === category) ??
                              {},
                          ),
                  },
                ]
              : [
                  ...categories.map((item) => ({
                    id: item.id,
                    label: name(item),
                  })),
                  { id: uncategorized, label: t("Uncategorized", "غير مصنف") },
                ]
            ).map((section) => {
              const rows = questions.data.items.filter((row) =>
                section.id === uncategorized
                  ? !row.category_ids?.length
                  : row.category_ids?.includes(section.id),
              );
              if (!rows.length && !category && section.id !== uncategorized)
                return null;
              return (
                <section className="forms-stack" key={section.id}>
                  <h2>{section.label}</h2>
                  {!rows.length && (
                    <p>
                      {t(
                        "No questions in this category on this page.",
                        "لا توجد أسئلة في هذه الفئة على هذه الصفحة.",
                      )}
                    </p>
                  )}
                  {!!rows.length && (
                    <div className="forms-table-wrap">
                      <table className="staff-table">
                        <thead>
                          <tr>
                            <th>{t("Question", "السؤال")}</th>
                            <th>{t("Answer format", "نوع الإجابة")}</th>
                            <th>{t("Usage", "الاستخدام")}</th>
                            <th>{t("Version", "النسخة")}</th>
                            <th>{t("Status", "الحالة")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr key={row.version_id}>
                              <td>
                                <button
                                  type="button"
                                  className="forms-link"
                                  disabled={operation.busy}
                                  onClick={() => openQuestion(row)}
                                >
                                  {t(row.text_en, row.text_ar)}
                                </button>
                                <p lang={t("ar", "en")}>
                                  {t(row.text_ar, row.text_en)}
                                </p>
                              </td>
                              <td>{formatName(row.question_type)}</td>
                              <td>{scopeName(row.usage_scope)}</td>
                              <td>{row.version_number}</td>
                              <td>
                                <span className="forms-badge">
                                  {statusName(row.status)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })}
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
      {view === "categories" && (
        <>
          <DirectoryStatus
            pending={resources.categories.isPending}
            error={resources.categories.isError}
          />
          <div className="forms-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>{t("Category", "الفئة")}</th>
                  <th>{t("Usage", "الاستخدام")}</th>
                  <th>{t("Status", "الحالة")}</th>
                </tr>
              </thead>
              <tbody>
                {categoryRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        type="button"
                        className="forms-link"
                        onClick={() =>
                          setEditor({ kind: "category", record: row })
                        }
                      >
                        {name(row)}
                      </button>
                      <p lang={t("ar", "en")}>{t(row.name_ar, row.name_en)}</p>
                    </td>
                    <td>{scopeName(row.usage_scope)}</td>
                    <td>
                      {row.is_active
                        ? t("Active", "نشطة")
                        : t("Inactive", "غير نشطة")}
                    </td>
                  </tr>
                ))}
                {(!q.trim() ||
                  t("Uncategorized", "غير مصنف")
                    .toLowerCase()
                    .includes(q.trim().toLowerCase())) && (
                  <tr>
                    <td>
                      <button
                        type="button"
                        className="forms-link"
                        onClick={() => onView("questions")}
                      >
                        {t("Uncategorized", "غير مصنف")}
                      </button>
                    </td>
                    <td>{t("Roles and jobs", "الأدوار والوظائف")}</td>
                    <td>{t("Built-in", "افتراضية")}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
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
function CategoryEditor({
  record,
  lookups,
  onClose,
  onSaved,
}: {
  record?: Category;
  lookups: NonNullable<
    ReturnType<typeof useEditorResources>["lookups"]["data"]
  >;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useFormsText();
  const name = useName();
  const operation = useFormsOperation();
  const { id, ...initial } = record ?? {
    id: undefined,
    name_en: "",
    name_ar: "",
    description_en: "",
    description_ar: "",
    usage_scope: "both" as const,
    is_active: true,
  };
  const [values, setValues] = useState(initial);
  return (
    <section className="forms-workspace forms-stack">
      <div className="forms-between">
        <h1>{record ? name(record) : t("New category", "فئة جديدة")}</h1>
        <Button
          type="button"
          variant="secondary"
          disabled={operation.busy}
          onClick={onClose}
        >
          {t("Back to categories", "العودة إلى الفئات")}
        </Button>
      </div>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      <form
        className="forms-stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!values.name_en.trim() || !values.name_ar.trim()) return;
          void operation.run(async () => {
            await formsStore.saveCategory(
              {
                ...values,
                name_en: values.name_en.trim(),
                name_ar: values.name_ar.trim(),
              },
              id,
            );
            onSaved();
          }, true);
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
        <div>
          <Button type="submit" disabled={operation.busy}>
            {t("Save category", "حفظ الفئة")}
          </Button>
        </div>
      </form>
    </section>
  );
}

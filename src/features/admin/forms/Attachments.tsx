import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "../../../components/ui/primitives";
import { Pager } from "./BankPicker";
import {
  DefinitionEditor,
  useEditorResources,
  useFormsOperation,
} from "./Editors";
import { Check, FormMessage, useFormsText, useName } from "./fields";
import { formsStore } from "./store";
import type { FormDetail, Target } from "./model";

export function AttachedForms({ target }: { target: Target }) {
  const t = useFormsText();
  const name = useName();
  const client = useQueryClient();
  const operation = useFormsOperation();
  const [view, setView] = useState<"list" | "library" | "drafts" | "create">(
    "list",
  );
  const [form, setForm] = useState<FormDetail>();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<FormDetail>();
  const [required, setRequired] = useState(true);
  const links = useQuery({
    enabled: true,
    queryKey: ["dynamic-forms", "attachments", target.scope, target.id],
    queryFn: () => formsStore.attachments(target),
  });
  const library = useQuery({
    enabled: view === "library",
    queryKey: [
      "dynamic-forms",
      "compatible-library",
      target.scope,
      search,
      page,
    ],
    queryFn: () =>
      formsStore.library(target.scope, {
        q: search || undefined,
        page,
        page_size: 10,
      }),
  });
  const drafts = useQuery({
    enabled: view === "drafts",
    queryKey: ["dynamic-forms", "one-off-drafts", target.scope, search, page],
    queryFn: () =>
      formsStore.forms({
        scope: target.scope,
        status: "draft",
        library: false,
        q: search || undefined,
        page,
        page_size: 10,
      }),
  });
  const strict = selection?.blueprint.eligibility.some(
    (rule) => rule.is_strict,
  );
  const invalidate = () =>
    client.invalidateQueries({ queryKey: ["dynamic-forms"] });
  function close() {
    setSelection(undefined);
    setForm(undefined);
    setView("list");
  }
  async function attach() {
    if (!selection) return;
    await operation.run(async () => {
      await formsStore.attach(
        target,
        selection.version_id,
        !!strict || required,
      );
      close();
      await invalidate();
    });
  }
  return (
    <section
      className="forms-card forms-stack"
      aria-label={t("Attached forms", "النماذج المرفقة")}
    >
      <div className="forms-between">
        <div>
          <h2>{t("Attached forms", "النماذج المرفقة")}</h2>
          <p>{target.label}</p>
        </div>
        {view === "list" && (
          <div className="forms-inline">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSearch("");
                setPage(1);
                setView("library");
              }}
            >
              {t("Attach from library", "إرفاق من المكتبة")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setView("create")}
            >
              {target.scope === "job"
                ? t("Create a new form", "إنشاء نموذج جديد")
                : t("Create one-off form", "إنشاء نموذج خاص")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearch("");
                setPage(1);
                setView("drafts");
              }}
            >
              {t("Resume one-off draft", "متابعة مسودة نموذج خاص")}
            </Button>
          </div>
        )}
      </div>
      {operation.error && <FormMessage error>{operation.error}</FormMessage>}
      {operation.stale && (
        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              void operation.run(async () => {
                close();
                await invalidate();
              }, true)
            }
          >
            {t("Reload attachments", "إعادة تحميل الإرفاقات")}
          </Button>
        </div>
      )}
      {view === "list" && (
        <>
          {links.isPending && (
            <FormMessage>
              {t("Loading attachments…", "جارٍ تحميل الإرفاقات…")}
            </FormMessage>
          )}
          {links.isError && (
            <FormMessage error>
              {t("Unable to load attachments.", "تعذّر تحميل الإرفاقات.")}
            </FormMessage>
          )}
          {links.data?.length === 0 && (
            <FormMessage>
              {t("No forms are attached.", "لا توجد نماذج مرفقة.")}
            </FormMessage>
          )}
          <ul className="forms-results">
            {links.data?.map((row) => (
              <li key={row.id} className="forms-between">
                <div>
                  <strong>
                    {name(row) || t("Untitled form", "نموذج بلا عنوان")}
                  </strong>
                  <p>
                    {t("Version", "النسخة")} {row.version_number} ·{" "}
                    {row.is_required
                      ? t("Required", "إلزامي")
                      : t("Optional", "اختياري")}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={operation.busy || operation.stale}
                  onClick={() => {
                    if (
                      window.confirm(
                        t(
                          "Remove this attachment?",
                          "هل تريد إزالة هذا الإرفاق؟",
                        ),
                      )
                    )
                      void operation.run(async () => {
                        await formsStore.detach(target, row.id);
                        await invalidate();
                      });
                  }}
                >
                  {t("Remove attachment", "إزالة الإرفاق")}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {view === "library" && (
        <>
          <div className="forms-between">
            <label className="forms-field">
              {t("Search Form Library", "بحث في مكتبة النماذج")}
              <input
                value={search}
                type="search"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                  setSelection(undefined);
                }}
              />
            </label>
            <Button
              variant="ghost"
              type="button"
              disabled={operation.busy}
              onClick={close}
            >
              {t("Cancel", "إلغاء")}
            </Button>
          </div>
          {library.isPending && (
            <FormMessage>
              {t("Loading library…", "جارٍ تحميل المكتبة…")}
            </FormMessage>
          )}
          {library.isError && (
            <FormMessage error>
              {t("Unable to load the library.", "تعذّر تحميل المكتبة.")}
            </FormMessage>
          )}
          {library.data?.items.length === 0 && (
            <FormMessage>
              {t(
                "No compatible published forms.",
                "لا توجد نماذج منشورة متوافقة.",
              )}
            </FormMessage>
          )}
          <ul className="forms-results">
            {library.data?.items.map((row) => (
              <li key={row.version_id}>
                <Button
                  variant="secondary"
                  type="button"
                  aria-pressed={selection?.version_id === row.version_id}
                  disabled={operation.busy || operation.stale}
                  onClick={() =>
                    void operation.run(async () => {
                      const selected = await formsStore.form(row.version_id);
                      setSelection(selected);
                      const existing = links.data?.find(
                        (link) => link.version_id === selected.version_id,
                      );
                      setRequired(existing?.is_required ?? true);
                    })
                  }
                >
                  {name(row) || t("Untitled form", "نموذج بلا عنوان")} ·{" "}
                  {t("Version", "النسخة")} {row.version_number}
                </Button>
              </li>
            ))}
          </ul>
          {library.data && (
            <Pager
              page={page}
              total={library.data.total}
              size={library.data.page_size}
              onChange={setPage}
            />
          )}
          {selection && (
            <div className="forms-inline">
              <Check
                label={t("Required form", "نموذج إلزامي")}
                checked={!!strict || required}
                disabled={strict}
                onChange={setRequired}
              />
              <Button
                type="button"
                disabled={operation.busy || operation.stale}
                onClick={() => void attach()}
              >
                {t("Attach selected version", "إرفاق النسخة المحددة")}
              </Button>
            </div>
          )}
        </>
      )}
      {view === "drafts" && (
        <>
          <div className="forms-between">
            <label className="forms-field">
              {t("Search one-off drafts", "بحث في مسودات النماذج الخاصة")}
              <input
                value={search}
                type="search"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              disabled={operation.busy}
              onClick={close}
            >
              {t("Cancel", "إلغاء")}
            </Button>
          </div>
          {drafts.isPending && (
            <FormMessage>
              {t("Loading drafts…", "جارٍ تحميل المسودات…")}
            </FormMessage>
          )}
          {drafts.isError && (
            <FormMessage error>
              {t("Unable to load drafts.", "تعذّر تحميل المسودات.")}
            </FormMessage>
          )}
          {drafts.data?.items.length === 0 && (
            <FormMessage>
              {t("No compatible one-off drafts.", "لا توجد مسودات متوافقة.")}
            </FormMessage>
          )}
          <ul className="forms-results">
            {drafts.data?.items.map((row) => (
              <li key={row.version_id}>
                <Button
                  variant="secondary"
                  type="button"
                  disabled={operation.busy || operation.stale}
                  onClick={() =>
                    void operation.run(async () => {
                      setForm(await formsStore.form(row.version_id));
                      setView("create");
                    })
                  }
                >
                  {name(row) || t("Untitled form", "نموذج بلا عنوان")} ·{" "}
                  {t("Version", "النسخة")} {row.version_number}
                </Button>
              </li>
            ))}
          </ul>
          {drafts.data && (
            <Pager
              page={page}
              total={drafts.data.total}
              size={drafts.data.page_size}
              onChange={setPage}
            />
          )}
        </>
      )}
      {view === "create" && (
        <OneOffForm
          record={form}
          target={target}
          onClose={close}
          onUpdate={(value, attached) => {
            if (attached) close();
            else setForm(value);
            void invalidate();
          }}
        />
      )}
    </section>
  );
}
function OneOffForm({
  record,
  target,
  onClose,
  onUpdate,
}: {
  record?: FormDetail;
  target: Target;
  onClose: () => void;
  onUpdate: (value: FormDetail, attached?: boolean) => void;
}) {
  const t = useFormsText();
  const { lookups, categories, references } = useEditorResources();
  if (lookups.isError || categories.isError)
    return (
      <FormMessage error>
        {t("Unable to load editor settings.", "تعذّر تحميل إعدادات المحرر.")}
      </FormMessage>
    );
  if (!lookups.data || !categories.data)
    return (
      <FormMessage>
        {t("Loading editor settings…", "جارٍ تحميل إعدادات المحرر…")}
      </FormMessage>
    );
  return (
    <DefinitionEditor
      key={
        record
          ? record.version_id +
            ":" +
            record.row_version +
            ":" +
            record.settings.row_version
          : "new"
      }
      record={record}
      context={target}
      lookups={lookups.data}
      categories={categories.data}
      references={references.data}
      onClose={onClose}
      onUpdate={onUpdate}
    />
  );
}

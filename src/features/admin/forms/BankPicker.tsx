import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "../../../components/ui/primitives";
import { Dropdown, Check, FormMessage, useFormsText, useName } from "./fields";
import { formsStore } from "./store";
import type { BankDetail, Category, Scope } from "./model";

import {
  availableQuestions,
  bankDirectory,
  matches,
  pageOf,
  uncategorized,
} from "./directories";
export function CategoryFilter({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useFormsText();
  const name = useName();
  return (
    <Dropdown
      label={t("Category", "الفئة")}
      empty={t("All categories", "كل الفئات")}
      value={value}
      onChange={onChange}
      items={[
        { value: uncategorized, label: t("Uncategorized", "غير مصنف") },
        ...categories.map((category) => ({
          value: category.id,
          label: name(category),
        })),
      ]}
    />
  );
}

export function BankPicker({
  scope,
  categories,
  targetCategory,
  tabbed = false,
  onAdd,
  onClose,
}: {
  scope: Scope;
  categories: Category[];
  tabbed?: boolean;
  targetCategory?: Category;
  onAdd: (questions: BankDetail[]) => void | Promise<void>;
  onClose: () => void;
}) {
  const t = useFormsText();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<"categories" | "bank">("bank");
  const [categorySearch, setCategorySearch] = useState("");
  const browseCategories = tabbed && tab === "categories" && !category;
  const recent = !!targetCategory && !search.trim() && !category;
  const name = useName();
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const result = useQuery({
    enabled: !browseCategories,
    queryKey: [
      "dynamic-forms",
      "bank-picker",
      scope,
      targetCategory?.id,
      category,
    ],
    queryFn: () =>
      targetCategory
        ? availableQuestions(category, targetCategory)
        : bankDirectory(category, scope, true),
    select: (rows) =>
      pageOf(
        rows.filter(
          (row) =>
            row.is_active !== false &&
            (targetCategory ||
              scope !== "both" ||
              row.usage_scope === "both") &&
            matches(search, row.text_en, row.text_ar),
        ),
        page,
        targetCategory ? 5 : 10,
      ),
  });
  async function add() {
    setBusy(true);
    setFailed(false);
    try {
      await onAdd(await Promise.all(chosen.map(formsStore.question)));
      setChosen([]);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="forms-card forms-stack"
      aria-label={t("Select bank questions", "اختيار أسئلة من البنك")}
    >
      {tabbed && (
        <div
          className="forms-inline"
          role="tablist"
          aria-label={t("Question source", "مصدر الأسئلة")}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              const next = e.currentTarget.querySelector<HTMLButtonElement>(
                '[role="tab"][aria-selected="false"]',
              );
              next?.focus();
              next?.click();
            }
          }}
        >
          {(["categories", "bank"] as const).map((k) => (
            <Button
              key={k}
              type="button"
              variant={tab === k ? "primary" : "secondary"}
              role="tab"
              aria-selected={tab === k}
              tabIndex={tab === k ? 0 : -1}
              onClick={() => {
                setTab(k);
                setCategory("");
                setSearch("");
                setPage(1);
              }}
            >
              {k === "categories"
                ? t("Question categories", "فئات الأسئلة")
                : t("Question bank", "بنك الأسئلة")}
            </Button>
          ))}
        </div>
      )}
      {!tabbed && !targetCategory && (
        <div className="forms-between">
          <h3>{t("Select bank questions", "اختيار أسئلة من البنك")}</h3>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            {t("Close", "إغلاق")}
          </Button>
        </div>
      )}
      {browseCategories ? (
        <>
          <label className="forms-field">
            {t("Search categories", "بحث في الفئات")}
            <input
              type="search"
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
            />
          </label>
          <ul className="forms-results">
            {categories
              .filter((c) =>
                [c.name_en, c.name_ar].some((n) =>
                  n?.toLowerCase().includes(categorySearch.toLowerCase()),
                ),
              )
              .map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="posting-link"
                    onClick={() => {
                      setCategory(c.id);
                      setPage(1);
                    }}
                  >
                    {name(c)}
                  </button>
                </li>
              ))}
          </ul>
        </>
      ) : (
        <>
          {tabbed && tab === "categories" && (
            <button
              type="button"
              className="posting-link"
              onClick={() => {
                setCategory("");
                setSearch("");
                setPage(1);
              }}
            >
              {t("All categories", "كل الفئات")} /{" "}
              {name(categories.find((c) => c.id === category) ?? {})}
            </button>
          )}
          <div className="forms-grid">
            <label className="forms-field">
              {t("Search questions", "بحث عن أسئلة")}
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            {!tabbed && (
              <CategoryFilter
                value={category}
                categories={categories}
                onChange={(value) => {
                  setCategory(value);
                  setPage(1);
                }}
              />
            )}
          </div>
          {recent && <h3>{t("Recent questions", "أحدث الأسئلة")}</h3>}
          {result.isPending && (
            <FormMessage>
              {t("Loading questions…", "جارٍ تحميل الأسئلة…")}
            </FormMessage>
          )}
          {(result.isError || failed) && (
            <FormMessage error>
              {t(
                "Unable to load or add these questions. Try again.",
                "تعذّر تحميل هذه الأسئلة أو إضافتها. حاول مجددًا.",
              )}
            </FormMessage>
          )}
          {result.data?.items.map((row) => (
            <Check
              key={row.version_id}
              label={t(row.text_en, row.text_ar)}
              checked={chosen.includes(row.version_id)}
              onChange={(checked) =>
                setChosen(
                  checked
                    ? [...chosen, row.version_id]
                    : chosen.filter((id) => id !== row.version_id),
                )
              }
            />
          ))}
          {result.data && !recent && (
            <Pager
              page={page}
              total={result.data.total}
              size={result.data.page_size}
              onChange={setPage}
            />
          )}
          {result.data?.items.length === 0 && (
            <FormMessage>
              {t("No matching questions.", "لا توجد أسئلة مطابقة.")}
            </FormMessage>
          )}
        </>
      )}
      <div>
        <Button
          type="button"
          disabled={!chosen.length || busy}
          onClick={() => void add()}
        >
          {t("Add selected questions", "إضافة الأسئلة المحددة")}
        </Button>
      </div>
    </section>
  );
}

export function Pager({
  page,
  total,
  size,
  onChange,
}: {
  page: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}) {
  const t = useFormsText();
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1 && page === 1) return null;
  return (
    <div className="forms-inline forms-pagination">
      <Button
        type="button"
        variant="secondary"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {t("Previous", "السابق")}
      </Button>
      <span>
        {t("Page", "صفحة")} {page} / {pages}
      </span>
      <Button
        type="button"
        variant="secondary"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        {t("Next", "التالي")}
      </Button>
    </div>
  );
}

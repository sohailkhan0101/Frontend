import type { BankRow, Category, Filters, Page } from "./model";
import { scopeCompatible } from "./fields";
import { formsStore } from "./store";

export const uncategorized = "uncategorized";

async function* pages<T>(
  list: (filters: Filters) => Promise<Page<T>>,
  filters: Partial<Filters>,
) {
  for (let page = 1; ; page++) {
    const result = await list({ ...filters, page, page_size: 50 });
    if (!result.items.length || result.page !== page) return;
    yield result.items;
    if (page * result.page_size >= result.total) return;
  }
}

export async function findDraftVersion<
  T extends { id: string; version_id: string },
>(list: (filters: Filters) => Promise<Page<T>>, id: string) {
  for await (const items of pages(list, { status: "draft" })) {
    const match = items.find((item) => item.id === id);
    if (match) return match.version_id;
  }
}

// The list endpoints can return several versions of the same bank item or form.
export async function latestRecords<
  T extends { id: string; version_number: number },
>(
  list: (filters: Filters) => Promise<Page<T>>,
  filters: Partial<Filters> = {},
) {
  const records = new Map<string, T>();
  for await (const items of pages(list, filters)) {
    for (const item of items) {
      const current = records.get(item.id);
      if (!current || item.version_number > current.version_number)
        records.set(item.id, item);
    }
  }
  return [...records.values()];
}

export function pageOf<T>(rows: T[], page: number, page_size: number): Page<T> {
  const offset = (page - 1) * page_size;
  return {
    items: rows.slice(offset, offset + page_size),
    page,
    page_size,
    total: rows.length,
  };
}

export async function bankDirectory(
  category = "",
  scope?: Filters["scope"],
  publishedOnly = false,
) {
  const listed = await latestRecords(formsStore.questions, {
    scope: scope === "both" ? undefined : scope,
    category_id: category && category !== uncategorized ? category : undefined,
    status: publishedOnly ? "published" : undefined,
  });
  const rows =
    scope === "both"
      ? listed.filter((row) => row.usage_scope === "both")
      : listed;
  return category === uncategorized
    ? (await withCategories(rows)).filter((row) => !row.category_ids.length)
    : rows;
}

async function withCategories(rows: BankRow[]) {
  const result: (BankRow & { category_ids: string[] })[] = [];
  // Some directory responses omit membership. Bound the number of simultaneous detail reads.
  for (let start = 0; start < rows.length; start += 8) {
    const batch = await Promise.all(
      rows.slice(start, start + 8).map(async (row) => {
        if (row.category_ids) return { ...row, category_ids: row.category_ids };
        const detail = await formsStore.question(row.version_id);
        return {
          ...row,
          category_ids: detail.settings.category_ids,
          is_active: detail.settings.is_active,
          created_at: row.created_at ?? detail.created_at,
        };
      }),
    );
    result.push(...batch);
  }
  return result;
}

export async function availableQuestions(category: string, target: Category) {
  const rows = await bankDirectory(
    category,
    target.usage_scope === "both" ? undefined : target.usage_scope,
  );
  const candidates = (await withCategories(rows)).filter(
    (row) =>
      row.is_active !== false &&
      !row.category_ids.includes(target.id) &&
      scopeCompatible(target.usage_scope, row.usage_scope),
  );
  // Keep the API ordering when creation timestamps are unavailable.
  if (candidates.every((row) => row.created_at))
    candidates.sort(
      (a, b) => Date.parse(b.created_at!) - Date.parse(a.created_at!),
    );
  return candidates;
}

export function matches(q: string, ...labels: (string | null | undefined)[]) {
  const term = q.trim().toLocaleLowerCase();
  return (
    !term || labels.some((label) => label?.toLocaleLowerCase().includes(term))
  );
}

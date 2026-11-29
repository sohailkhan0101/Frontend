import type { Collection, Params, Store } from "./catalogue";

// The API defaults to active entries. Keep retired entries reachable for managers.
export async function directoryPage(
  store: Store,
  c: Collection,
  args: Params,
  manage: boolean,
) {
  const active = await store.list(c, { ...args, is_active: true });
  if (!manage) return active;
  const size = Number(args.page_size);
  const start = (Number(args.page) - 1) * size;
  const offset = Math.max(0, start - active.total);
  const inactivePage = size ? Math.floor(offset / size) + 1 : 1;
  const inactiveArgs = {
    ...args,
    is_active: false,
    ...(size ? { page: inactivePage } : {}),
  };
  const inactive = await store.list(c, inactiveArgs);
  const total = active.total + inactive.total;
  if (!size)
    return { rows: [...active.rows, ...inactive.rows], total, pages: 1 };
  const rows = [...active.rows, ...inactive.rows.slice(offset % size)].slice(
    0,
    size,
  );
  if (
    rows.length < size &&
    start + rows.length < total &&
    inactivePage < inactive.pages
  ) {
    const next = await store.list(c, {
      ...inactiveArgs,
      page: inactivePage + 1,
    });
    rows.push(...next.rows.slice(0, size - rows.length));
  }
  return { rows, total, pages: Math.ceil(total / size) };
}

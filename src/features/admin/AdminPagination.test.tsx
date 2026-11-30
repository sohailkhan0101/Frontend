import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { PreferencesProvider } from "../../stores/preferences";
import { AdminPagination } from "./AdminPagination";
beforeEach(() => vi.stubGlobal("sessionStorage", { getItem: () => "en" }));
afterEach(() => vi.unstubAllGlobals());

it.each([
  { page: 1, pages: 36, visible: [1, 2, 3] },
  { page: 30, pages: 36, visible: [29, 30, 31] },
  { page: 36, pages: 36, visible: [34, 35, 36] },
  { page: 2, pages: 2, visible: [1, 2] },
  { page: 1, pages: 1, visible: [1] },
])("shows nearby pages and available directions on page $page of $pages", ({ page, pages, visible }) => {
  const html = renderToStaticMarkup(
    <PreferencesProvider>
      <AdminPagination page={page} pages={pages} onChange={() => {}} />
    </PreferencesProvider>,
  );
  expect([...html.matchAll(/>(\d+)<\/button>/g)].map(match => Number(match[1]))).toEqual(visible);
  expect(html).toContain(`aria-current="page" aria-label="Page ${page}"`);
  for (const [label, disabled] of [
    ["First", page === 1], ["Previous", page === 1],
    ["Next", page === pages], ["Last", page === pages],
  ] as const) {
    expect(html.includes(`aria-label="${label} page" disabled`)).toBe(disabled);
  }
});

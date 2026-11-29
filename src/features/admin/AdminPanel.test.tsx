import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it } from "vitest";
import { PreferencesProvider } from "../../stores/preferences";
import { AdminPanel } from "./AdminPanel";

function renderRoute(path: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <PreferencesProvider>
        <Routes>
          <Route path="/admin/:section?" element={<AdminPanel />} />
        </Routes>
      </PreferencesProvider>
    </MemoryRouter>
  );
}

it("opens the overview with entry points for staff access and taxonomy", () => {
  const html = renderRoute("/admin");
  expect(html).toContain("<h1>Overview</h1>");
  expect(html).toContain('href="/admin/staff"');
  expect(html).toContain('href="/admin/taxonomy"');
});

it.each([["staff", "Staff access"], ["taxonomy", "Occupational catalogue"]])(
  "opens the %s workspace directly without a session",
  (slug, title) => {
    const html = renderRoute(`/admin/${slug}`);
    expect(html).toContain(`<h1>${title}</h1>`);
    expect(html).toContain(slug === "staff" ? "Create an admin account" : "Planned workspace");
    expect(html).toContain('aria-current="page"');
  }
);

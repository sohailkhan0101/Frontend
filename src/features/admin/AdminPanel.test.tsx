import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Providers } from "../../app/providers";
import { AdminRoute } from "./AdminRoute";
import { AdminPanel } from "./AdminPanel";

vi.mock("../../app/guestPreview", () => ({ guestPreview: true }));

beforeEach(() => vi.stubGlobal("sessionStorage", { getItem: (key: string) => key === "preferred_locale" ? "en" : null }));
afterEach(() => vi.unstubAllGlobals());

const manager = {id: "manager", roles: ["super_admin"], permissions: ["user.admin_manage", "worker.access_manage", "taxonomy.view", "reference_data.manage"]};
function renderRoute(path: string, element = <AdminPanel viewer={manager} />) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Providers>
        <Routes>
          <Route path="/admin/:section?" element={element} />
        </Routes>
      </Providers>
    </MemoryRouter>
  );
}

it("opens the overview with entry points for staff access and taxonomy", () => {
  const html = renderRoute("/admin");
  expect(html).toContain("<h1>Overview</h1>");
  expect(html).toContain("Sign out</button>");
  expect(html).toContain('href="/admin/staff"');
  expect(html).toContain('Taxonomy<');
  expect(html).toContain("Master data");
});

it.each([["staff", "Staff access"], ["taxonomy", "Occupational roles"]])(
  "renders the %s workspace inside the Admin panel",
  (slug, title) => {
    const html = renderRoute(`/admin/${slug}`);
    expect(html).toContain(`<h1>${title}</h1>`);
    expect(html).toContain(slug === "staff" ? "Search admins" : "Shared terms");
    expect(html).toContain('aria-current="page"');
  }
);

it("expands master data with editable reference lists and no location management", () => {
  const html = renderRoute("/admin/master-data");
  expect(html).toContain("Languages");
  expect(html).toContain("Education levels");
  expect(html).toContain("Upload document types");
  expect(html).not.toContain("Locations");
});

it.each(["/admin", "/admin/staff", "/admin/taxonomy?view=categories"])(
  "withholds the Admin shell at %s while verifying access",
  (path) => {
    const html = renderRoute(path, <AdminRoute />);
    expect(html).toContain('role="status"');
    expect(html).not.toContain("admin-shell");
  },
);

it("gates staff direct links on both the role and the effective permission", () => {
  for (const viewer of [{...manager, roles:["finance_admin"]},{...manager, permissions:["worker.access_manage"]}]) {
    const html = renderRoute("/admin/staff", <AdminPanel viewer={viewer}/>);
    expect(html).toContain("Access unavailable");
    expect(html).not.toContain("Create admin");
    expect(html).not.toContain('href="/admin/staff"');
    expect(html).toContain('href="/admin/workers"');
  }
});

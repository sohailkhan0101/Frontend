import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WorkPreferencesEditor } from "./WorkPreferencesEditor";
import { RolePicker } from "./RolePicker";
import { workPreferencesApi } from "../../../api/work-preferences.api";
import { messages } from "../../../i18n/messages";

const preferences = vi.hoisted(() => ({ locale: "en" }));
vi.mock("../../../stores/preferences", () => ({
  usePreferences: () => ({
    locale: preferences.locale,
    t: (key: keyof typeof messages) =>
      messages[key] ? messages[key][preferences.locale === "ar" ? 1 : 0] : key,
  }),
}));

vi.mock("./skills.service", () => ({
  loadSkills: () =>
    Promise.resolve({
      languages: [],
      educations: [],
      credentials: [],
      languageOptions: [],
      educationLevels: [],
      documentTypes: [],
      removedLanguages: [],
      removedEducations: [],
      removedCredentials: [],
    }),
  saveSkills: () => Promise.resolve(),
  validateSkills: () => {},
  skillsFieldErrors: () => ({}),
}));

vi.mock("./useRoleSearch", () => ({
  useRoleSearch: () => ({
    roles: [],
    loading: false,
    error: null,
    retry: () => {},
  }),
}));

afterEach(() => {
  preferences.locale = "en";
});

it("renders a back button to navigate to the previous section", () => {
  vi.spyOn(workPreferencesApi, "get").mockResolvedValue(null);
  const queryClient = new QueryClient();

  const html = renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/onboarding/work"]}>
        <WorkPreferencesEditor />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(html).toContain("button-ghost");
  expect(html).toContain(messages.back[0]);
});

it("renders the back button in Arabic when locale is Arabic", () => {
  preferences.locale = "ar";
  vi.spyOn(workPreferencesApi, "get").mockResolvedValue(null);
  const queryClient = new QueryClient();

  const html = renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/onboarding/work"]}>
        <WorkPreferencesEditor />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  preferences.locale = "en";
  expect(html).toContain("button-ghost");
  expect(html).toContain(messages.back[1]);
});

it("pins the selected role once at the top of the All roles results", () => {
  const roleItem = {
    id: "role-1",
    subcategory_id: "00000000-0000-0000-0000-000000000001",
    profile_code: "event_usher",
    slug: "event-usher",
    name_en: "Event Usher",
    name_ar: "مرشد فعاليات",
    description_en: "Assisting attendees",
    description_ar: "مساعدة الحضور",
    sort_order: 1,
    is_active: true,
  };

  const html = renderToStaticMarkup(
    <RolePicker
      search=""
      onSearch={() => {}}
      roles={[{ ...roleItem, id: "role-2", name_en: "Event Assistant" }, roleItem]}
      selected={roleItem}
      onSelect={() => {}}
      loading={false}
      error={null}
      retry={() => {}}
    />,
  );

  expect(html).not.toContain("role-list--single");
  expect(html.match(/aria-label="Event Usher"/g)).toHaveLength(1);
  expect(html.indexOf('aria-label="Event Usher"')).toBeLessThan(
    html.indexOf('aria-label="Event Assistant"'),
  );
  expect(html).toContain('class="role-card selected"');
});

it("renders the selected role card in Arabic when locale is Arabic", () => {
  preferences.locale = "ar";
  const roleItem = {
    id: "role-1",
    subcategory_id: "00000000-0000-0000-0000-000000000001",
    profile_code: "event_usher",
    slug: "event-usher",
    name_en: "Event Usher",
    name_ar: "مرشد فعاليات",
    description_en: "Assisting attendees",
    description_ar: "مساعدة الحضور",
    sort_order: 1,
    is_active: true,
  };

  const html = renderToStaticMarkup(
    <RolePicker
      search=""
      onSearch={() => {}}
      roles={[roleItem]}
      selected={roleItem}
      onSelect={() => {}}
      loading={false}
      error={null}
      retry={() => {}}
    />,
  );

  preferences.locale = "en";
  expect(html).toContain('class="role-card selected"');
  expect(html).toContain("مرشد فعاليات");
});

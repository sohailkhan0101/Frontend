import { afterEach, expect, it, vi } from "vitest";
import { isValidElement } from "react";
import { LiveSkillsFields } from "./LiveSkillsFields";
import type { SkillsState } from "./skills.service";
import { messages } from "../../../i18n/messages";

const preferences = vi.hoisted(() => ({ locale: "en" }));
vi.mock("../../../stores/preferences", () => ({
  usePreferences: () => ({
    locale: preferences.locale,
    t: (key: keyof typeof messages) =>
      messages[key] ? messages[key][preferences.locale === "ar" ? 1 : 0] : key,
  }),
}));

afterEach(() => {
  preferences.locale = "en";
});

function createMockDraft(): SkillsState {
  return {
    languages: [],
    educations: [],
    credentials: [],
    levels: [],
    languageOptions: [
      { id: "lang-en", name_en: "English", name_ar: "الإنجليزية", is_active: true },
      { id: "lang-ar", name_en: "Arabic", name_ar: "العربية", is_active: true },
      { id: "lang-fr", name_en: "French", name_ar: "الفرنسية", is_active: true },
    ],
    types: [],
    removedEducation: [],
    removedLanguages: [],
    removedDocuments: [],
  };
}

function getLanguageSectionChildren(vdom: ReturnType<typeof LiveSkillsFields>) {
  const languagesSection = (vdom as any).props.children.find(
    (child: any) => isValidElement<{ id?: string }>(child) && child.props.id === "languages",
  );
  return languagesSection.props.children[1].props.children;
}

function getLanguageSelectOptions(vdom: ReturnType<typeof LiveSkillsFields>, rowIndex: number) {
  const sectionChildren = getLanguageSectionChildren(vdom);
  const cards = Array.isArray(sectionChildren[0]) ? sectionChildren[0] : [sectionChildren[0]];
  const card = cards[rowIndex];
  const cardChildren = card.props.children;
  const formGrid = cardChildren[1];
  const languageSelect = formGrid.props.children[0];
  const optionElements = languageSelect.props.children.flat(Infinity);
  return (optionElements as any[]).map((opt) => ({
    value: opt.props.value,
    label: opt.props.children,
  }));
}

function getAddButton(vdom: ReturnType<typeof LiveSkillsFields>) {
  return getLanguageSectionChildren(vdom)[1];
}

it("shows all languages when only one language block exists with no selection", () => {
  const draft = createMockDraft();
  draft.languages = [{ key: "row-1", language: "", proficiency: "" }];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });
  const options = getLanguageSelectOptions(vdom, 0);

  expect(options.map((o) => o.value)).toEqual(["", "lang-en", "lang-ar", "lang-fr"]);
});

it("excludes already selected languages from subsequent language block dropdowns", () => {
  const draft = createMockDraft();
  draft.languages = [
    { key: "row-1", language: "lang-en", proficiency: "fluent_native" },
    { key: "row-2", language: "", proficiency: "" },
  ];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });

  // First block retains its own selected language ("lang-en")
  const row1Options = getLanguageSelectOptions(vdom, 0);
  expect(row1Options.map((o) => o.value)).toEqual(["", "lang-en", "lang-ar", "lang-fr"]);

  // Second block excludes "lang-en" because it was selected in row 1
  const row2Options = getLanguageSelectOptions(vdom, 1);
  expect(row2Options.map((o) => o.value)).toEqual(["", "lang-ar", "lang-fr"]);
});

it("excludes languages selected across multiple blocks mutually", () => {
  const draft = createMockDraft();
  draft.languages = [
    { key: "row-1", language: "lang-en", proficiency: "fluent_native" },
    { key: "row-2", language: "lang-ar", proficiency: "intermediate" },
    { key: "row-3", language: "", proficiency: "" },
  ];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });

  // Row 1 excludes lang-ar, includes lang-en and lang-fr
  const row1Options = getLanguageSelectOptions(vdom, 0);
  expect(row1Options.map((o) => o.value)).toEqual(["", "lang-en", "lang-fr"]);

  // Row 2 excludes lang-en, includes lang-ar and lang-fr
  const row2Options = getLanguageSelectOptions(vdom, 1);
  expect(row2Options.map((o) => o.value)).toEqual(["", "lang-ar", "lang-fr"]);

  // Row 3 excludes both lang-en and lang-ar, only has lang-fr
  const row3Options = getLanguageSelectOptions(vdom, 2);
  expect(row3Options.map((o) => o.value)).toEqual(["", "lang-fr"]);
});

it("disables add button when all available languages are added", () => {
  const draft = createMockDraft();
  draft.languages = [
    { key: "row-1", language: "lang-en", proficiency: "fluent_native" },
    { key: "row-2", language: "lang-ar", proficiency: "intermediate" },
    { key: "row-3", language: "lang-fr", proficiency: "basic" },
  ];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });
  const addButton = getAddButton(vdom);

  expect(addButton.props.disabled).toBe(true);
});

it("renders the language section above the 'A little more to share?' optional intro", () => {
  const draft = createMockDraft();
  draft.languages = [{ key: "row-1", language: "lang-en", proficiency: "fluent_native" }];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });
  const fragmentChildren = (vdom as any).props.children;

  const languagesIndex = fragmentChildren.findIndex(
    (child: any) => isValidElement<{ id?: string }>(child) && child.props.id === "languages",
  );
  const optionalIntroIndex = fragmentChildren.findIndex(
    (child: any) =>
      isValidElement<{ className?: string }>(child) &&
      child.props.className === "optional-intro",
  );

  expect(languagesIndex).toBeGreaterThan(-1);
  expect(optionalIntroIndex).toBeGreaterThan(-1);
  expect(languagesIndex).toBeLessThan(optionalIntroIndex);
});

it("does not render remove button when only one language is present because it is necessary", () => {
  const draft = createMockDraft();
  draft.languages = [{ key: "row-1", language: "lang-en", proficiency: "fluent_native" }];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });
  const sectionChildren = getLanguageSectionChildren(vdom);
  const cards = Array.isArray(sectionChildren[0]) ? sectionChildren[0] : [sectionChildren[0]];
  const cardChildren = cards[0].props.children;
  const sectionTitle = cardChildren[0];

  // sectionTitle children: [ <h2>...</h2>, removeButton? ]
  expect(sectionTitle.props.children[1]).toBeFalsy();
});

it("renders remove button when multiple languages are present", () => {
  const draft = createMockDraft();
  draft.languages = [
    { key: "row-1", language: "lang-en", proficiency: "fluent_native" },
    { key: "row-2", language: "lang-ar", proficiency: "intermediate" },
  ];

  const vdom = LiveSkillsFields({ draft, changed: () => {} });
  const sectionChildren = getLanguageSectionChildren(vdom);
  const cards = Array.isArray(sectionChildren[0]) ? sectionChildren[0] : [sectionChildren[0]];
  const row1Title = cards[0].props.children[0];
  const row2Title = cards[1].props.children[0];

  expect(row1Title.props.children[1]).toBeTruthy();
  expect(row2Title.props.children[1]).toBeTruthy();
});

it("initializes a default empty language entry if draft.languages is empty", () => {
  const draft = createMockDraft();
  expect(draft.languages.length).toBe(0);

  LiveSkillsFields({ draft, changed: () => {} });
  expect(draft.languages.length).toBe(1);
  expect(draft.languages[0].language).toBe("");
  expect(draft.languages[0].proficiency).toBe("");
});


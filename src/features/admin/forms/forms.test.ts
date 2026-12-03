import { afterEach, expect, it } from "vitest";
import { http } from "../../../api/client";
import { formsApi } from "./api";
import { blankBlueprint, newQuestion, refreshBankPlacement } from "./model";
import {
  addFollowUp,
  changePlacement,
  questionOutline,
  moveSibling,
  updateTrigger,
} from "./placements";
import { latestRecords } from "./directories";
import { createPreviewStore } from "./previewStore";
import { evaluate, ruleIssues } from "./rules";

it("recalculates nested follow-ups and treats false and zero as answered", async () => {
  const root = { ...newQuestion(), question_type: "boolean" as const };
  const child = {
    ...newQuestion(),
    question_type: "integer" as const,
    visibility_group: "one",
  };
  const leaf = { ...newQuestion(), visibility_group: "two" };
  const blueprint = {
    ...blankBlueprint,
    questions: [leaf, child, root],
    groups: [
      {
        key: "one",
        match_mode: "all" as const,
        conditions: [
          {
            source_key: root.question_key,
            operator: "equals",
            comparison_value: false,
          },
        ],
      },
      {
        key: "two",
        match_mode: "all" as const,
        conditions: [
          {
            source_key: child.question_key,
            operator: "answered",
            comparison_value: null,
          },
        ],
      },
    ],
  };
  const answers = { [root.question_key]: false, [child.question_key]: 0 };
  expect(evaluate(blueprint, answers).visible).toEqual([leaf, child, root]);
  expect(
    evaluate(blueprint, { ...answers, [root.question_key]: true }).visible,
  ).toEqual([root]);
  const circular = {
    ...blueprint,
    questions: [leaf, child, { ...root, visibility_group: "two" }],
  };
  expect(
    ruleIssues(circular, await createPreviewStore().lookups()).some(
      (issue) => issue.reason === "cycle",
    ),
  ).toBe(true);
});

it("keeps bank settings and content revisions separate and preserves a published version", async () => {
  const store = createPreviewStore();
  const question = {
    ...newQuestion(),
    text_en: "An uncategorized question",
    text_ar: "سؤال غير مصنف",
  };
  const draft = await store.createQuestion({
    code: crypto.randomUUID(),
    question,
    usage_scope: "role",
    category_ids: [],
  });
  const initial = await store.questions({
    page: 1,
    page_size: 20,
    q: question.text_en,
  });
  expect(initial.items[0].category_ids).toEqual([]);
  const published = await store.questionAction(
    draft.version_id,
    "publish",
    draft.row_version,
  );
  const revision = await store.questionAction(
    published.version_id,
    "revise",
    published.row_version,
  );
  const updated = await store.saveQuestion(
    revision.version_id,
    revision.row_version,
    { ...question, text_en: "Updated wording" },
  );
  const category = (await store.categories("role"))[0];
  await store.questionSettings(updated.id, {
    ...updated.settings,
    category_ids: [category.id],
  });
  const reloaded = await store.question(revision.version_id);
  expect(reloaded.row_version).toBe(updated.row_version);
  expect(reloaded.settings.row_version).toBe(updated.settings.row_version + 1);
  expect((await store.question(published.version_id)).question.text_en).toBe(
    question.text_en,
  );
  await expect(
    store.saveQuestion(revision.version_id, revision.row_version, question),
  ).rejects.toMatchObject({ status: 409 });
});

it("requires a required attachment for strict forms and adopts new published versions explicitly", async () => {
  const store = createPreviewStore();
  const selected = (await store.targets("job", "", 1)).items[0];
  const target = {
    scope: "job" as const,
    id: selected.id,
    label: selected.name_en,
  };
  const draft = await store.createForm({
    usage_scope: "job",
    is_reusable: true,
    name_en: "Job form",
    name_ar: "نموذج الوظيفة",
    blueprint: {
      ...blankBlueprint,
      eligibility: [
        {
          group: "rule",
          is_strict: true,
          failure_message_en: "Required",
          failure_message_ar: "مطلوب",
        },
      ],
    },
  });
  const attach = {
    scope: "job" as const,
    target_id: target.id,
    is_required: true,
  };
  await expect(
    store.formAction(draft.version_id, "publish", draft.row_version, {
      ...attach,
      is_required: false,
    }),
  ).rejects.toMatchObject({ status: 422 });
  expect((await store.form(draft.version_id)).status).toBe("draft");
  const published = await store.formAction(
    draft.version_id,
    "publish",
    draft.row_version,
    attach,
  );
  const revision = await store.formAction(
    published.version_id,
    "revise",
    published.row_version,
  );
  const updated = await store.formAction(
    revision.version_id,
    "publish",
    revision.row_version,
  );
  expect((await store.attachments(target))[0].version_number).toBe(1);
  await store.attach(target, updated.version_id, true);
  expect(await store.attachments(target)).toMatchObject([
    { version_number: 2, is_required: true },
  ]);
});

const previousAdapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = previousAdapter;
});
it("uses the documented role and job attachment methods with server pagination and no session", async () => {
  const calls: unknown[] = [];
  http.defaults.adapter = async (config) => {
    calls.push([
      config.method,
      config.url,
      config.data && JSON.parse(config.data),
    ]);
    expect(config.headers.get("Authorization")).toBeUndefined();
    const data =
      config.url === "/admin/jobs"
        ? {
            items: [{ id: "job", title_en: "Exhibition crew", title_ar: null }],
            pagination: { total_items: 26, page: 1, page_size: 25 },
          }
        : [];
    return { data, status: 200, statusText: "OK", headers: {}, config };
  };
  const page = await formsApi.targets("job", "Exhibition", 1);
  expect(page.total).toBe(26);
  expect(page.items[0].name_ar).toBe("Exhibition crew");
  await formsApi.attachments({ scope: "role", id: "role", label: "Usher" });
  const job = { scope: "job" as const, id: "job", label: "Exhibition crew" };
  await formsApi.attach(job, "version", false);
  await formsApi.detach(job, "attachment");
  expect(calls).toEqual([
    ["get", "/admin/jobs", undefined],
    ["get", "/admin/roles/role/forms", undefined],
    [
      "post",
      "/admin/jobs/job/forms",
      { is_required: false, version_id: "version" },
    ],
    ["delete", "/admin/jobs/job/forms/attachment", undefined],
  ]);
});

it("deletes only the selected draft revision from guest preview", async () => {
  const store = createPreviewStore();
  const list = { page: 1, page_size: 20 };
  const question = (await store.questions(list)).items[0];
  const published = await store.question(question.version_id);
  const draft = await store.questionAction(
    published.version_id,
    "revise",
    published.row_version,
  );
  await expect(
    store.deleteDraft("question", draft.version_id, draft.row_version + 1),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    store.deleteDraft("question", published.version_id, published.row_version),
  ).rejects.toMatchObject({ status: 409 });
  await store.deleteDraft("question", draft.version_id, draft.row_version);
  await expect(store.question(draft.version_id)).rejects.toMatchObject({
    status: 404,
  });
  expect((await store.question(published.version_id)).status).toBe("published");

  const form = await store.form((await store.forms(list)).items[0].version_id);
  const formDraft = await store.formAction(
    form.version_id,
    "revise",
    form.row_version,
  );
  await store.deleteDraft("form", formDraft.version_id, formDraft.row_version);
  await expect(store.form(formDraft.version_id)).rejects.toMatchObject({
    status: 404,
  });
  expect((await store.form(form.version_id)).status).toBe("published");
});

it("supplies complete preview forms with valid rules and sample answers", async () => {
  const store = createPreviewStore();
  const lookups = await store.lookups();
  const filters = { page: 1, page_size: 20 };
  const categories = await store.categories();
  const questions = await store.questions(filters);
  expect(categories.length).toBeGreaterThanOrEqual(7);
  expect(questions.total).toBeGreaterThanOrEqual(18);
  expect(
    questions.items.some((question) => !question.category_ids?.length),
  ).toBe(true);
  for (const category of categories) {
    const { items } = await store.questions({
      ...filters,
      category_id: category.id,
    });
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(
      items.every((question) => question.category_ids?.includes(category.id)),
    ).toBe(true);
  }
  const { items } = await store.forms(filters);
  expect(items.length).toBeGreaterThanOrEqual(8);
  const shift = await store.form(items[0].version_id);
  const [evening, date, travel] = shift.blueprint.questions;
  expect(date.visibility_group).toBe(travel.visibility_group);
  expect(
    evaluate(shift.blueprint, { [evening.question_key]: false }).visible,
  ).toEqual([evening]);
  for (const item of items) {
    const { version_id, blueprint } = await store.form(item.version_id);
    const sample = store.exampleAnswers(version_id);
    expect(blueprint.questions.length).toBeGreaterThanOrEqual(3);
    expect(blueprint.instructions_en).toBeTruthy();
    expect(blueprint.instructions_ar).toBeTruthy();
    expect(ruleIssues(blueprint, lookups)).toEqual([]);
    expect(sample).toBeDefined();
    expect(evaluate(blueprint, sample ?? {}).visible).toHaveLength(
      blueprint.questions.length,
    );
  }
});

it("creates option-specific follow-ups, and clears references when an option or parent is removed", async () => {
  const car = {
    option_key: crypto.randomUUID(),
    value_code: "car",
    label_en: "Car",
    label_ar: "سيارة",
  };
  const bus = {
    option_key: crypto.randomUUID(),
    value_code: "bus",
    label_en: "Bus",
    label_ar: "حافلة",
  };
  const parent = {
    ...newQuestion(),
    question_type: "multi_select" as const,
    options: [car, bus],
  };
  const last = newQuestion();
  const start = { ...blankBlueprint, questions: [parent, last] };
  const first = addFollowUp(start, parent, car.option_key)!;
  expect(first.blueprint.questions).toEqual([parent, first.child, last]);
  expect(addFollowUp(first.blueprint, first.child, "text")).toBeUndefined();
  expect(
    addFollowUp(start, { ...parent, question_type: "integer" }, true),
  ).toBeUndefined();
  const second = addFollowUp(first.blueprint, parent, bus.option_key)!;
  const blueprint = second.blueprint;
  expect(
    evaluate(blueprint, { [parent.question_key]: [car.option_key] }).visible,
  ).toEqual([parent, first.child, last]);
  const removed = changePlacement(blueprint, parent, {
    ...parent,
    options: [bus],
  });
  expect(removed.groups).toEqual([blueprint.groups[1]]);
  const legacy = (group: string) => ({
    group,
    is_strict: false,
    failure_message_en: "Prefer this answer",
    failure_message_ar: "تفضّل هذه الإجابة",
  });
  const retained = legacy(blueprint.groups[1].key);
  const edited = changePlacement(
    { ...blueprint, eligibility: [legacy(blueprint.groups[0].key), retained] },
    parent,
    { ...parent, options: [bus] },
  );
  expect(edited.eligibility).toEqual([retained]);
  expect(ruleIssues(edited, await createPreviewStore().lookups())).toEqual([]);
  expect(
    removed.questions.find((q) => q.question_key === first.child.question_key)
      ?.visibility_group,
  ).toBeNull();
  expect(ruleIssues(removed, await createPreviewStore().lookups())).toEqual([]);
  const sibling = {
    ...newQuestion(),
    visibility_group: second.child.visibility_group,
  };
  const shared = { ...removed, questions: [...removed.questions, sibling] };
  expect(changePlacement(shared, second.child).groups).toEqual(removed.groups);
  const detached = changePlacement(removed, second.child, {
    ...second.child,
    visibility_group: null,
  });
  expect(detached.groups).toEqual([]);
  const noParent = changePlacement(shared, removed.questions[0]);
  expect(noParent.groups).toEqual([]);
  expect(noParent.questions.every((q) => !q.visibility_group)).toBe(true);
});

it("returns one directory record per parent, including across version pages", async () => {
  const rows = [
    { id: "a", version_number: 1 },
    { id: "b", version_number: 1 },
    { id: "a", version_number: 2 },
  ];
  const result = await latestRecords(async ({ page }) => ({
    page,
    page_size: 2,
    total: 3,
    items: rows.slice((page - 1) * 2, page * 2),
  }));
  expect(result).toEqual([rows[2], rows[1]]);
});

it("uses the version ID and latest version lock to save and publish a complete blueprint", async () => {
  const blueprint = {
    ...blankBlueprint,
    title_en: "Travel",
    eligibility: [
      {
        group: "preference",
        is_strict: true,
        failure_message_en: "Evenings preferred",
        failure_message_ar: "يفضل المساء",
      },
    ],
    questions: [newQuestion()],
  };
  const settings = {
    row_version: 7,
    usage_scope: "job",
    is_active: true,
    is_reusable: true,
    name_en: "Travel",
    name_ar: "السفر",
  };
  const calls: unknown[] = [];
  http.defaults.adapter = async (config) => {
    calls.push([
      config.method,
      config.url,
      config.data && JSON.parse(config.data),
    ]);
    return {
      status: 200,
      statusText: "OK",
      headers: {},
      config,
      data: {
        id: "version",
        definition_id: "definition",
        row_version: calls.length,
        version_number: 1,
        status: "draft",
        settings,
        blueprint,
      },
    };
  };
  const draft = await formsApi.form("version");
  expect(draft.id).toBe("definition");
  expect(draft.settings.row_version).toBe(7);
  const saved = await formsApi.saveForm(
    draft.version_id,
    draft.row_version,
    blueprint,
  );
  await formsApi.formAction(saved.version_id, "publish", saved.row_version);
  expect(calls).toEqual([
    ["get", "/admin/forms/definitions/versions/version", undefined],
    [
      "patch",
      "/admin/forms/definitions/versions/version",
      {
        row_version: 1,
        blueprint,
      },
    ],
    [
      "post",
      "/admin/forms/definitions/versions/version/publish",
      { row_version: 2 },
    ],
  ]);
});

it("numbers nested children, appends siblings and moves a whole branch with its parent", () => {
  const parent = { ...newQuestion(), question_type: "boolean" as const };
  const other = newQuestion();
  const first = addFollowUp(
    { ...blankBlueprint, questions: [parent, other] },
    parent,
    true,
  )!;
  const branch = { ...first.child, question_type: "boolean" as const };
  const nested = addFollowUp(
    changePlacement(first.blueprint, first.child, branch),
    branch,
    false,
  )!;
  const second = addFollowUp(nested.blueprint, parent, false)!;
  const outline = questionOutline(second.blueprint);
  expect(outline.map((r) => [r.number, r.question.question_key])).toEqual([
    ["1", parent.question_key],
    ["1.1", branch.question_key],
    ["1.1.1", nested.child.question_key],
    ["1.2", second.child.question_key],
    ["2", other.question_key],
  ]);
  const moved = moveSibling(second.blueprint, outline[0], 1);
  expect(moved.questions.map((q) => q.question_key)).toEqual(
    [other, parent, branch, nested.child, second.child].map(
      (q) => q.question_key,
    ),
  );
  expect(questionOutline(moved).map((r) => r.number)).toEqual([
    "1",
    "2",
    "2.1",
    "2.1.1",
    "2.2",
  ]);
});

it("edits a single follow-up independently when siblings use the same trigger", () => {
  const parent = { ...newQuestion(), question_type: "boolean" as const };
  const first = addFollowUp(
    { ...blankBlueprint, questions: [parent] },
    parent,
    true,
  )!;
  const sibling = {
    ...newQuestion(),
    visibility_group: first.child.visibility_group,
  };
  const group = first.blueprint.groups[0];
  const changed = updateTrigger(
    { ...first.blueprint, questions: [...first.blueprint.questions, sibling] },
    sibling,
    {
      ...group,
      conditions: [{ ...group.conditions[0], comparison_value: false }],
    },
  );
  expect(
    evaluate(changed, { [parent.question_key]: true }).visible.map(
      (q) => q.question_key,
    ),
  ).toEqual([parent.question_key, first.child.question_key]);
  expect(
    evaluate(changed, { [parent.question_key]: false }).visible.map(
      (q) => q.question_key,
    ),
  ).toEqual([parent.question_key, sibling.question_key]);
});

it("opens a published bank question from a named directory row whose detail omits scope", async () => {
  const question = {
    ...newQuestion(),
    text_en: "Available?",
    text_ar: "متاح؟",
  };
  const row = {
    id: "availability-template",
    version_id: "availability-version",
    version_number: 1,
    usage_scope: "job",
    name_en: question.text_en,
    name_ar: question.text_ar,
    status: "published",
  };
  http.defaults.adapter = async (config) => ({
    config,
    status: 200,
    statusText: "OK",
    headers: {},
    data: config.url?.endsWith("/questions")
      ? { items: [row], pagination: { page: 1, page_size: 20, total_items: 1 } }
      : {
          id: row.version_id,
          template_id: row.id,
          question,
          settings: { category_ids: [], is_active: true, row_version: 4 },
          status: row.status,
          row_version: 2,
          version_number: 1,
        },
  });
  const directory = await formsApi.questions({
    page: 1,
    page_size: 20,
    status: "published",
    scope: "job",
  });
  expect(directory.items[0].text_en).toBe(question.text_en);
  expect(await formsApi.question(directory.items[0].version_id)).toMatchObject({
    id: row.id,
    version_id: row.version_id,
    usage_scope: "job",
    row_version: 2,
    question,
  });
});

it.each(["questions", "definitions"] as const)(
  "resolves the scope of a cold %s detail from its own parent",
  async (kind) => {
    const parent = kind + "-cold",
      version = parent + "-v1";
    const question = newQuestion();
    const row = {
      id: parent,
      version_id: version,
      status: "published",
      version_number: 1,
      usage_scope: "role",
      name_en: "Equipment",
      name_ar: "معدات",
    };
    const detail = {
      id: version,
      status: "published",
      version_number: 1,
      row_version: 4,
      ...(kind === "questions"
        ? {
            template_id: parent,
            question,
            settings: { is_active: true, category_ids: [], row_version: 2 },
          }
        : {
            definition_id: parent,
            blueprint: blankBlueprint,
            settings: { is_active: true, is_reusable: true, row_version: 2 },
          }),
    };
    const calls: string[] = [];
    http.defaults.adapter = async (config) => {
      calls.push(config.url!);
      return {
        config,
        headers: {},
        status: 200,
        statusText: "OK",
        data: config.url?.endsWith(version)
          ? detail
          : {
              items: [
                config.params.page === 1
                  ? { ...row, id: "unrelated", usage_scope: "both" }
                  : row,
              ],
              pagination: {
                page: config.params.page,
                page_size: 1,
                total_items: 2,
              },
            },
      };
    };
    const open = kind === "questions" ? formsApi.question : formsApi.form;
    expect(await open(version)).toMatchObject({
      id: parent,
      version_id: version,
      usage_scope: "role",
      row_version: 4,
    });
    expect(calls).toHaveLength(3);
    await open(version);
    expect(calls).toHaveLength(4);
  },
);

it("keeps placement headings and flags a condition whose bank option was removed", async () => {
  const store = createPreviewStore();
  const original = {
    ...newQuestion(),
    question_type: "single_select" as const,
    section_title_en: "Travel to the venue",
    section_title_ar: "الوصول إلى الموقع",
    is_required: true,
    options: [
      {
        option_key: "shuttle",
        value_code: "shuttle",
        label_en: "Shuttle",
        label_ar: "الحافلة",
      },
    ],
  };
  const followUp = { ...newQuestion(), visibility_group: "pickup" };
  const blueprint = {
    ...blankBlueprint,
    questions: [original, followUp],
    groups: [
      {
        key: "pickup",
        match_mode: "all" as const,
        conditions: [
          {
            source_key: original.question_key,
            operator: "selected",
            option_key: "shuttle",
          },
        ],
      },
    ],
  };
  const latest = await store.createQuestion({
    code: "travel",
    usage_scope: "job",
    category_ids: [],
    question: {
      ...original,
      text_en: "Updated travel question",
      options: [],
      section_title_en: null,
      section_title_ar: null,
      is_required: false,
    },
  });
  const updated = refreshBankPlacement(blueprint, original, latest);
  expect(updated.questions[0]).toMatchObject({
    question_key: original.question_key,
    source_template_version_id: latest.version_id,
    text_en: "Updated travel question",
    is_required: true,
    section_title_en: original.section_title_en,
    section_title_ar: original.section_title_ar,
  });
  expect(updated.questions[1].visibility_group).toBe("pickup");
  expect(ruleIssues(updated, await store.lookups())).toContainEqual(
    expect.objectContaining({ reason: "value" }),
  );
});

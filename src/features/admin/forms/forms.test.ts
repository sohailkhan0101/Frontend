import { afterEach, expect, it } from "vitest";
import { http } from "../../../api/client";
import { formsApi } from "./api";
import { blankBlueprint, newQuestion } from "./model";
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

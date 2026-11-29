import { ApiError } from "../../../api/client";
import type { FormsStore } from "./api";
import { createFormExamples } from "./previewExamples";
import type { Answers } from "./rules";
import { field, type Row } from "../taxonomy/catalogue";
import { getPreviewCatalogue } from "../taxonomy/preview";
import { previewJobTargets } from "../events/preview";
import {
  formats,
  newQuestion,
  type Attachment,
  type BankDetail,
  type Category,
  type Filters,
  type FormDetail,
  type Lookups,
  type Page,
  type Scope,
  type Target,
} from "./model";

const option = (code: string, name_en: string, name_ar: string) => ({
  code,
  name_en,
  name_ar,
});
const operators = [
  option("answered", "Is answered", "تمت الإجابة"),
  option("unanswered", "Is unanswered", "لم تتم الإجابة"),
  option("equals", "Equals", "يساوي"),
  option("not_equals", "Does not equal", "لا يساوي"),
  option("selected", "Includes option", "يتضمن الخيار"),
  option("not_selected", "Excludes option", "يستبعد الخيار"),
  option("includes_any", "Includes any of", "يتضمن أيًا من"),
  option("includes_all", "Includes all of", "يتضمن كل"),
  option("includes_none", "Includes none of", "لا يتضمن أيًا من"),
  option("gt", "Greater than", "أكبر من"),
  option("gte", "At least", "على الأقل"),
  option("lt", "Less than", "أقل من"),
  option("lte", "At most", "على الأكثر"),
  option("between", "Between", "بين"),
];
const labels = [
  ["Short text", "نص قصير"],
  ["Paragraph", "فقرة"],
  ["Single choice", "اختيار واحد"],
  ["Multiple choice", "اختيارات متعددة"],
  ["Yes / No", "نعم / لا"],
  ["Whole number", "عدد صحيح"],
  ["Decimal", "عدد عشري"],
  ["Date", "تاريخ"],
  ["File upload", "رفع ملف"],
];
const choices = ["selected", "not_selected"];
const comparisons = [
  "equals",
  "not_equals",
  "gt",
  "gte",
  "lt",
  "lte",
  "between",
];
const supported = [
  [],
  [],
  choices,
  [...choices, "includes_any", "includes_all", "includes_none"],
  ["equals", "not_equals"],
  comparisons,
  comparisons,
  comparisons,
  [],
];
const lookups: Lookups = {
  answer_formats: formats.map((code, i) => ({
    ...option(code, labels[i][0], labels[i][1]),
    code,
    operators: ["answered", "unanswered", ...supported[i]],
  })),
  operators,
  usage_scopes: [
    option("role", "Roles", "الأدوار"),
    option("job", "Jobs", "الوظائف"),
    option("both", "Roles and jobs", "الأدوار والوظائف"),
  ],
  match_modes: [
    option("all", "All conditions", "كل الشروط"),
    option("any", "Any condition", "أي شرط"),
  ],
  eligibility_modes: [
    option("preference", "Preference", "تفضيل"),
    option("strict", "Strict requirement", "شرط إلزامي"),
  ],
  version_statuses: [
    option("draft", "Draft", "مسودة"),
    option("published", "Published", "منشور"),
    option("retired", "Retired", "متقاعد"),
  ],
};
function page<T>(
  rows: T[],
  filters: Pick<Filters, "page" | "page_size">,
): Page<T> {
  const start = (filters.page - 1) * filters.page_size;
  return {
    ...filters,
    items: structuredClone(rows.slice(start, start + filters.page_size)),
    total: rows.length,
  };
}
function visible(
  row: { usage_scope: Scope; status: string },
  { scope, status }: Filters,
) {
  return (
    (!scope ||
      row.usage_scope === scope ||
      (scope !== "both" && row.usage_scope === "both")) &&
    (!status || row.status === status)
  );
}
function matches(
  q: string | undefined,
  ...labels: (string | null | undefined)[]
) {
  return (
    !q ||
    labels.some((label) =>
      label?.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
    )
  );
}
function required<T>(value: T | undefined): T {
  if (!value) throw new ApiError("not_found", 404);
  return value;
}
function check(current: number, supplied: number) {
  if (current !== supplied) throw new ApiError("stale_version", 409);
}

export function createPreviewStore(): FormsStore & {
  exampleAnswers: (versionId: string) => Answers | undefined;
  deleteDraft: (
    kind: "question" | "form",
    versionId: string,
    version: number,
  ) => Promise<void>;
} {
  const uid = () => crypto.randomUUID();
  const categories: Category[] = [
    {
      id: uid(),
      name_en: "Event availability",
      name_ar: "التفرغ للفعاليات",
      usage_scope: "both",
      is_active: true,
    },
    {
      id: uid(),
      name_en: "Role experience",
      name_ar: "خبرة الدور",
      usage_scope: "role",
      is_active: true,
    },
  ];
  const bank: BankDetail[] = [
    {
      id: uid(),
      version_id: uid(),
      usage_scope: "both",
      version_number: 1,
      row_version: 1,
      status: "published",
      text_en: "Can you work evening shifts?",
      text_ar: "هل يمكنك العمل في الورديات المسائية؟",
      question_type: "boolean",
      question: {
        ...newQuestion(),
        question_type: "boolean",
        text_en: "Can you work evening shifts?",
        text_ar: "هل يمكنك العمل في الورديات المسائية؟",
      },
      settings: {
        row_version: 1,
        category_ids: [categories[0].id],
        is_active: true,
      },
    },
    {
      id: uid(),
      version_id: uid(),
      usage_scope: "both",
      version_number: 1,
      row_version: 1,
      status: "published",
      text_en: "What should the team know about your experience?",
      text_ar: "ما الذي ينبغي للفريق معرفته عن خبرتك؟",
      question_type: "paragraph",
      question: {
        ...newQuestion(),
        question_type: "paragraph",
        text_en: "What should the team know about your experience?",
        text_ar: "ما الذي ينبغي للفريق معرفته عن خبرتك؟",
      },
      settings: { row_version: 1, category_ids: [], is_active: true },
    },
  ];
  const getBank = (id: string) =>
    required(bank.find((row) => row.version_id === id));
  const examples = createFormExamples(bank[0]);
  const definitions = examples.map(({ form }) => form);
  const getForm = (id: string) =>
    required(definitions.find((row) => row.version_id === id));
  const links = new Map<string, (Attachment & { definitionId: string })[]>();
  const referenced = (row: Row) => ({
    id: row.id,
    name_en: field(row, "name_en"),
    name_ar: field(row, "name_ar"),
  });
  const languages = [
    { id: uid(), name_en: "Arabic", name_ar: "العربية" },
    { id: uid(), name_en: "English", name_ar: "الإنجليزية" },
  ];
  const countries = [
    { id: uid(), name_en: "Saudi Arabia", name_ar: "المملكة العربية السعودية" },
  ];
  function targetLinks(target: Target) {
    const key = target.scope + ":" + target.id;
    const rows = links.get(key) ?? [];
    links.set(key, rows);
    return rows;
  }
  function attachForm(target: Target, form: FormDetail, is_required: boolean) {
    const rows = targetLinks(target);
    if (
      form.status !== "published" ||
      !form.settings.is_active ||
      (form.usage_scope !== "both" && form.usage_scope !== target.scope) ||
      (!is_required &&
        form.blueprint.eligibility.some((rule) => rule.is_strict))
    )
      throw new ApiError("invalid_attachment", 422);
    const index = rows.findIndex((row) => row.definitionId === form.id);
    const entry = {
      id: uid(),
      definitionId: form.id,
      version_id: form.version_id,
      version_number: form.version_number,
      is_required,
      name_en: form.settings.name_en,
      name_ar: form.settings.name_ar,
      title_en: form.blueprint.title_en,
      title_ar: form.blueprint.title_ar,
    };
    if (index >= 0) rows[index] = entry;
    else rows.push(entry);
  }
  return {
    exampleAnswers: (versionId) =>
      examples.find(
        ({ form }) => form.version_id === versionId && form.row_version === 1,
      )?.answers,
    deleteDraft: async (kind, versionId, version) => {
      const rows = kind === "question" ? bank : definitions;
      const row = required(
        rows.find((entry) => entry.version_id === versionId),
      );
      check(row.row_version, version);
      if (row.status !== "draft") throw new ApiError("immutable_version", 409);
      rows.splice(
        rows.findIndex((entry) => entry.version_id === versionId),
        1,
      );
    },
    lookups: async () => lookups,
    categories: async (scope) =>
      structuredClone(
        categories.filter(
          (row) =>
            !scope || row.usage_scope === "both" || row.usage_scope === scope,
        ),
      ),
    saveCategory: async (fields, id) => {
      if (id)
        return structuredClone(
          Object.assign(
            required(categories.find((entry) => entry.id === id)),
            fields,
          ),
        );
      const row = { ...fields, id: uid() };
      categories.push(row);
      return structuredClone(row);
    },
    questions: async (filters) =>
      page(
        bank
          .filter(
            (row) =>
              visible(row, filters) &&
              matches(filters.q, row.text_en, row.text_ar) &&
              (!filters.category_id ||
                row.settings.category_ids.includes(filters.category_id)),
          )
          .map((row) => ({
            ...row,
            category_ids: row.settings.category_ids,
            is_active: row.settings.is_active,
          })),
        filters,
      ),
    createQuestion: async ({ question, usage_scope, category_ids }) => {
      const { text_en, text_ar, question_type } = question;
      const row: BankDetail = {
        id: uid(),
        version_id: uid(),
        version_number: 1,
        status: "draft",
        row_version: 1,
        usage_scope,
        text_en,
        text_ar,
        question_type,
        question,
        settings: { row_version: 1, category_ids, is_active: true },
      };
      bank.unshift(structuredClone(row));
      return structuredClone(row);
    },
    question: async (id) => structuredClone(getBank(id)),
    saveQuestion: async (id, version, question) => {
      const row = getBank(id);
      check(row.row_version, version);
      if (row.status !== "draft") throw new ApiError("immutable_version", 409);
      const { text_en, text_ar, question_type } = question;
      return structuredClone(
        Object.assign(row, {
          question: structuredClone(question),
          text_en,
          text_ar,
          question_type,
          row_version: version + 1,
        }),
      );
    },
    questionSettings: async (id, data) => {
      const current = required(bank.find((row) => row.id === id)).settings;
      check(current.row_version, data.row_version);
      for (const row of bank.filter((entry) => entry.id === id))
        row.settings = {
          ...structuredClone(data),
          row_version: data.row_version + 1,
        };
    },
    questionAction: async (id, action, version) => {
      const row = getBank(id);
      check(row.row_version, version);
      if (action === "revise") {
        if (
          bank.some((entry) => entry.id === row.id && entry.status === "draft")
        )
          throw new ApiError("draft_exists", 409);
        const draft = {
          ...structuredClone(row),
          version_id: uid(),
          version_number:
            Math.max(
              ...bank
                .filter((entry) => entry.id === row.id)
                .map((entry) => entry.version_number),
            ) + 1,
          row_version: 1,
          status: "draft" as const,
        };
        bank.unshift(draft);
        return structuredClone(draft);
      }
      row.status = action === "publish" ? "published" : "retired";
      row.row_version++;
      return structuredClone(row);
    },
    forms: async (filters) =>
      page(
        definitions
          .filter(
            (row) =>
              visible(row, filters) &&
              (filters.library === undefined ||
                row.settings.is_reusable === filters.library) &&
              matches(
                filters.q,
                row.settings.name_en,
                row.settings.name_ar,
                row.blueprint.title_en,
                row.blueprint.title_ar,
              ),
          )
          .map((row) => ({
            ...row,
            title_en: row.blueprint.title_en,
            title_ar: row.blueprint.title_ar,
          })),
        filters,
      ),
    createForm: async (data) => {
      const row: FormDetail = {
        ...structuredClone(data),
        id: uid(),
        version_id: uid(),
        version_number: 1,
        status: "draft",
        row_version: 1,
        settings: {
          row_version: 1,
          name_en: data.name_en,
          name_ar: data.name_ar,
          is_reusable: data.is_reusable,
          is_active: true,
        },
      };
      definitions.unshift(row);
      return structuredClone(row);
    },
    form: async (id) => structuredClone(getForm(id)),
    saveForm: async (id, version, blueprint) => {
      const row = getForm(id);
      check(row.row_version, version);
      if (row.status !== "draft") throw new ApiError("immutable_version", 409);
      row.blueprint = structuredClone(blueprint);
      row.row_version++;
      return structuredClone(row);
    },
    formSettings: async (id, data) => {
      const current = required(
        definitions.find((row) => row.id === id),
      ).settings;
      check(current.row_version, data.row_version);
      for (const row of definitions.filter((entry) => entry.id === id)) {
        row.settings = {
          ...structuredClone(data),
          row_version: data.row_version + 1,
        };
        Object.assign(row, { name_en: data.name_en, name_ar: data.name_ar });
      }
    },
    formAction: async (id, action, version, attach) => {
      const row = getForm(id);
      check(row.row_version, version);
      if (action === "revise") {
        if (
          definitions.some(
            (entry) => entry.id === row.id && entry.status === "draft",
          )
        )
          throw new ApiError("draft_exists", 409);
        const draft = {
          ...structuredClone(row),
          version_id: uid(),
          version_number:
            Math.max(
              ...definitions
                .filter((entry) => entry.id === row.id)
                .map((entry) => entry.version_number),
            ) + 1,
          row_version: 1,
          status: "draft" as const,
        };
        definitions.unshift(draft);
        return structuredClone(draft);
      }
      const next = {
        ...row,
        status:
          action === "publish" ? ("published" as const) : ("retired" as const),
        row_version: version + 1,
      };
      if (attach && action === "publish")
        attachForm(
          { scope: attach.scope, id: attach.target_id, label: "" },
          next,
          attach.is_required,
        );
      Object.assign(row, next);
      return structuredClone(row);
    },
    library: async (scope, filters) =>
      page(
        definitions
          .filter(
            (row) =>
              row.settings.is_reusable &&
              row.settings.is_active &&
              visible(row, { ...filters, scope, status: "published" }) &&
              matches(filters.q, row.settings.name_en, row.settings.name_ar),
          )
          .filter(
            (row, _, rows) =>
              !rows.some(
                (other) =>
                  other.id === row.id &&
                  other.version_number > row.version_number,
              ),
          ),
        filters,
      ),
    attachments: async (target) => structuredClone(targetLinks(target)),
    attach: async (target, id, isRequired) => {
      attachForm(target, getForm(id), isRequired);
    },
    detach: async (target, id) => {
      const rows = targetLinks(target);
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
    },
    targets: async (scope, search, currentPage) => {
      const params = { page: currentPage, page_size: 25 };
      if (scope === "job")
        return page(
          previewJobTargets()
            .map((row) => ({ ...row, name_ar: row.name_ar ?? row.name_en }))
            .filter((row) => matches(search, row.name_en, row.name_ar)),
          params,
        );
      const result = await getPreviewCatalogue().list("roles", {
        ...params,
        search,
      });
      return {
        ...params,
        total: result.total,
        items: result.rows.map(referenced),
      };
    },
    references: async () => ({
      language_id: structuredClone(languages),
      country_id: structuredClone(countries),
      taxonomy_credential_id: (
        await getPreviewCatalogue().list("credentials", {})
      ).rows.map(referenced),
    }),
  };
}

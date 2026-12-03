import { session } from "../../../stores/session";
import { z } from "zod";
import { request } from "../../../api/client";
import {
  attachmentSchema,
  bankDetailSchema,
  bankRowSchema,
  categorySchema,
  formDetailSchema,
  formRowSchema,
  lookupsSchema,
  referenceSchema,
  questionSchema,
  scopeSchema,
  type Action,
  type Attach,
  type BankDetail,
  type Blueprint,
  type Category,
  type Filters,
  type FormDetail,
  type Page,
  type Question,
  type Scope,
  type Target,
} from "./model";

const root = "/admin/forms";
const categoryList = collection(categorySchema, "categories");
// Version details can omit scope. The directory and creation request supply it.
const parentScopes = new Map<string, Scope>();
let scopeGeneration = session.generation();
function currentScopes() {
  if (scopeGeneration !== session.generation()) {
    parentScopes.clear();
    scopeGeneration = session.generation();
  }
  return parentScopes;
}
function rememberScope<T extends { id: string; usage_scope: Scope }>(row: T) {
  currentScopes().set(row.id, row.usage_scope);
  return row;
}
const bankListRow = z
  .preprocess((raw) => {
    const row = z
      .object({ name_en: z.string(), name_ar: z.string() })
      .passthrough()
      .safeParse(raw);
    return row.success
      ? { text_en: row.data.name_en, text_ar: row.data.name_ar, ...row.data }
      : raw;
  }, bankRowSchema)
  .transform(rememberScope);
const formListRow = formRowSchema.transform(rememberScope);
const bankPage = (filters: Filters) =>
  pagination(bankListRow, "questions", filters);
const formPage = (filters: Filters) =>
  pagination(formListRow, "definitions", filters);
// Version detail uses id for the version. Directory rows use id for the parent.
const versionFields = z
  .object({
    id: z.string(),
    usage_scope: scopeSchema.optional(),
    settings: z.object({ usage_scope: scopeSchema.optional() }).passthrough(),
  })
  .passthrough();
const bankVersion = (scope?: Scope) =>
  versionFields
    .extend({
      template_id: z.string(),
      question: questionSchema,
    })
    .transform((row) => ({
      ...row,
      id: row.template_id,
      version_id: row.id,
      usage_scope:
        row.usage_scope ??
        row.settings.usage_scope ??
        scope ??
        currentScopes().get(row.template_id),
      text_en: row.question.text_en,
      text_ar: row.question.text_ar,
      question_type: row.question.question_type,
    }));
const bankDetailResponse = (scope?: Scope) =>
  z.preprocess(
    (input) => bankVersion(scope).safeParse(input).data ?? input,
    bankDetailSchema.transform(rememberScope),
  );
const formVersion = (scope?: Scope) =>
  versionFields
    .extend({
      definition_id: z.string(),
    })
    .transform((row) => ({
      ...row,
      id: row.definition_id,
      version_id: row.id,
      usage_scope:
        row.usage_scope ??
        row.settings.usage_scope ??
        scope ??
        currentScopes().get(row.definition_id),
    }));
const formDetailResponse = (scope?: Scope) =>
  z.preprocess(
    (input) => formVersion(scope).safeParse(input).data ?? input,
    formDetailSchema.transform(rememberScope),
  );
const pageMeta = z.union([
  z.object({ total: z.number(), page: z.number(), page_size: z.number() }),
  z
    .object({
      total_items: z.number(),
      page: z.number(),
      page_size: z.number(),
    })
    .transform(({ total_items, ...page }) => ({ total: total_items, ...page })),
]);
const attachmentList = collection(attachmentSchema, "attachments");
const refList = (key: string) => collection(referenceSchema, key);
const jobReference = z
  .object({
    id: z.string(),
    title_en: z.string().nullable(),
    title_ar: z.string().nullable(),
  })
  .transform(({ id, title_en, title_ar }) => ({
    id,
    name_en: title_en ?? title_ar ?? "",
    name_ar: title_ar ?? title_en ?? "",
  }));

function collection<S extends z.ZodType>(schema: S, key: string) {
  const list = z.array(schema);
  return z.union([
    list,
    z.object({ [key]: list }).transform((data) => data[key]),
    z.object({ items: list }).transform((data) => data.items),
  ]);
}
function pagination<S extends z.ZodType>(
  schema: S,
  key: string,
  filters: Filters,
) {
  return z.union([
    z
      .object({ items: z.array(schema), pagination: pageMeta })
      .transform(({ items, pagination }): Page<z.output<S>> => ({
        items,
        ...pagination,
      })),
    z.object({
      items: z.array(schema),
      total: z.number(),
      page: z.number(),
      page_size: z.number(),
    }),
    collection(schema, key).transform((items): Page<z.output<S>> => ({
      items,
      page: filters.page,
      page_size: filters.page_size,
      total:
        (filters.page - 1) * filters.page_size +
        items.length +
        (items.length === filters.page_size ? 1 : 0),
    })),
  ]);
}
const key = encodeURIComponent;
const categoryPath = root + "/categories";
const questionPath = root + "/questions";
const formPath = root + "/definitions";
const versionPath = (path: string, id: string) => path + "/versions/" + key(id);
const targetPath = ({ scope, id }: Target) =>
  "/admin/" + scope + "s/" + key(id) + "/forms";
const get = <T>(url: string, schema: z.ZodType<T>, params?: object) =>
  request<T>(
    { url, params },
    schema,
    session.get().kind === "access" ? "access" : "public",
  );
const write = <T>(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  schema: z.ZodType<T>,
  data?: object,
) =>
  request<T>(
    { url, method, data },
    schema,
    session.get().kind === "access" ? "access" : "public",
    false,
  );

// Private version reads may precede any directory visit (for example, a bank refresh).
async function readVersion<T>(
  path: string,
  id: string,
  parentField: string,
  response: (scope?: Scope) => z.ZodType<T>,
  list: (params: Filters) => Promise<Page<{ id: string; usage_scope: Scope }>>,
) {
  const raw = await get(versionPath(path, id), z.unknown());
  const version = versionFields.safeParse(raw);
  if (version.success) {
    const parent = version.data[parentField];
    if (
      typeof parent === "string" &&
      !version.data.usage_scope &&
      !version.data.settings.usage_scope &&
      !currentScopes().has(parent)
    ) {
      for (let page = 1; ; page++) {
        const result = await list({ page, page_size: 50 });
        const owner = result.items.find((row) => row.id === parent);
        if (owner) return response(owner.usage_scope).parse(raw);
        if (!result.items.length || page * result.page_size >= result.total)
          break;
      }
    }
  }
  return response().parse(raw);
}

export type CategoryFields = Omit<Category, "id">;
export type BankCreate = {
  code: string;
  usage_scope: Scope;
  category_ids: string[];
  question: Question;
};
export type FormCreate = {
  name_en?: string | null;
  name_ar?: string | null;
  usage_scope: Scope;
  is_reusable: boolean;
  blueprint: Blueprint;
};

export const formsApi = {
  lookups: () => get(root + "/lookups", lookupsSchema),
  categories: (scope?: "role" | "job") =>
    get(categoryPath, categoryList, { scope }),
  saveCategory: async (
    data: CategoryFields,
    id?: string,
  ): Promise<Category> => {
    if (id) {
      await write(categoryPath + "/" + key(id), "PATCH", z.unknown(), data);
      return { ...data, id };
    }
    const created = await write(
      categoryPath,
      "POST",
      categorySchema.pick({ id: true }),
      data,
    );
    return { ...data, id: created.id };
  },
  questions: (params: Filters) => get(questionPath, bankPage(params), params),
  createQuestion: (data: BankCreate) =>
    write(questionPath, "POST", bankDetailResponse(data.usage_scope), data),
  question: (id: string) =>
    readVersion<BankDetail>(
      questionPath,
      id,
      "template_id",
      bankDetailResponse,
      (params) => get(questionPath, bankPage(params), params),
    ),
  saveQuestion: (id: string, row_version: number, question: Question) =>
    write(versionPath(questionPath, id), "PATCH", bankDetailResponse(), {
      row_version,
      question,
    }),
  questionSettings: (id: string, data: BankDetail["settings"]) =>
    write(
      questionPath + "/" + key(id) + "/settings",
      "PATCH",
      z.unknown(),
      data,
    ),
  questionAction: (id: string, action: Action, row_version: number) =>
    write(
      versionPath(questionPath, id) + "/" + action,
      "POST",
      bankDetailResponse(),
      { row_version },
    ),
  forms: (params: Filters) => get(formPath, formPage(params), params),
  createForm: (data: FormCreate) =>
    write(formPath, "POST", formDetailResponse(data.usage_scope), data),
  form: (id: string) =>
    readVersion<FormDetail>(
      formPath,
      id,
      "definition_id",
      formDetailResponse,
      (params) => get(formPath, formPage(params), params),
    ),
  saveForm: (id: string, row_version: number, blueprint: Blueprint) =>
    write(versionPath(formPath, id), "PATCH", formDetailResponse(), {
      row_version,
      blueprint,
    }),
  formSettings: (id: string, data: FormDetail["settings"]) =>
    write(formPath + "/" + key(id) + "/settings", "PATCH", z.unknown(), data),
  formAction: (
    id: string,
    action: Action,
    row_version: number,
    attach?: Attach,
  ) =>
    write(
      versionPath(formPath, id) + "/" + action,
      "POST",
      formDetailResponse(),
      {
        row_version,
        ...(attach && { attach }),
      },
    ),
  library: (scope: Target["scope"], params: Filters) =>
    get(
      root + "/" + scope + "-library",
      pagination(formListRow, "forms", params),
      params,
    ),
  attachments: (target: Target) => get(targetPath(target), attachmentList),
  attach: async (
    target: Target,
    version_id: string,
    is_required: boolean,
  ): Promise<void> => {
    await write(targetPath(target), "POST", z.unknown(), {
      version_id,
      is_required,
    });
  },
  detach: async (target: Target, id: string): Promise<void> => {
    await write(targetPath(target) + "/" + key(id), "DELETE", z.unknown());
  },
  targets: (scope: Target["scope"], search: string, page: number) =>
    get(
      scope === "role" ? "/taxonomy/roles" : "/admin/jobs",
      scope === "role"
        ? pagination(referenceSchema, "roles", { page, page_size: 25 })
        : pagination(jobReference, "jobs", { page, page_size: 25 }),
      { page, page_size: 25, ...(search.trim() && { search: search.trim() }) },
    ),
  references: async () => {
    const [language_id, country_id, taxonomy_credential_id] = await Promise.all(
      [
        get("/reference-data/languages", refList("languages")),
        get("/reference-data/countries", refList("countries")),
        get("/taxonomy/credentials", refList("credentials"), {
          is_active: true,
        }),
      ],
    );
    return { language_id, country_id, taxonomy_credential_id };
  },
};
export type FormsStore = typeof formsApi;

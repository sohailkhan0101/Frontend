import { z } from "zod";
import { ApiError, request } from "./client";
export const roleSchema = z.object({
  id: z.uuid(),
  subcategory_id: z.uuid(),
  profile_code: z.string(),
  slug: z.string(),
  name_en: z.string(),
  name_ar: z.string().nullable(),
  description_en: z.string().nullable(),
  description_ar: z.string().nullable(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
});
const roleListSchema = z.object({
  items: z.array(roleSchema),
  pagination: z.object({
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    total_items: z.number().int().nonnegative(),
    total_pages: z.number().int().nonnegative(),
    has_next: z.boolean(),
    has_previous: z.boolean(),
  }),
});
export type TaxonomyRole = z.infer<typeof roleSchema>;
export function roleText(role: TaxonomyRole, locale: "en" | "ar") {
  return {
    name: locale === "ar" ? role.name_ar || role.name_en : role.name_en,
    description:
      locale === "ar"
        ? role.description_ar || role.description_en
        : role.description_en,
  };
}
export const taxonomyApi = {
  roles: (
    search: string,
    page: number,
    pageSize: number,
    signal?: AbortSignal,
  ) =>
    request(
      {
        url: "/taxonomy/roles",
        signal,
        params: {
          page,
          page_size: pageSize,
          is_active: true,
          include_deleted: false,
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      },
      roleListSchema,
      "access",
    ),
};
export async function searchRoles(
  search: string,
  signal?: AbortSignal,
  browseAll = false,
): Promise<TaxonomyRole[]> {
  const fetchAll = browseAll || !!search.trim();
  let page = 1;
  const roles = new Map<string, TaxonomyRole>();
  do {
    if (signal?.aborted) throw new ApiError("request_cancelled");
    const response = await taxonomyApi.roles(
      search,
      page,
      fetchAll ? 100 : 6,
      signal,
    );
    if (response.pagination.page !== page)
      throw new ApiError("invalid_response");
    for (const role of response.items) roles.set(role.id, role);
    if (!fetchAll || !response.pagination.has_next) break;
    if (page >= response.pagination.total_pages || !response.items.length)
      throw new ApiError("invalid_response");
    page++;
  } while (true);
  return [...roles.values()];
}

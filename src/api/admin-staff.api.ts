import { z } from "zod";
import { request } from "./client";

// Assignable business roles from the AdminAccountRequest contract.
export const staffRole = z.enum([
  "super_admin", "profile_review_admin", "operations_admin", "finance_admin", "policy_compliance_admin",
]);
const roleOption = z.object({ code: staffRole, name_en: z.string(), name_ar: z.string() });
export type StaffRole = z.infer<typeof staffRole>;
export type RoleOption = z.infer<typeof roleOption>;

const directoryAccount = z.object({
  id: z.uuid(),
  email: z.email(),
  roles: z.array(z.string()),
  account_status: z.string(),
  row_version: z.number().int(),
});
export type StaffAccount = z.infer<typeof directoryAccount>;
export const staffApi = {
  list: (search: string, page: number, page_size: number) =>
    request(
      {
        url: "/auth/admins",
        params: { search: search.trim() || undefined, page, page_size },
      },
      z.object({
        items: directoryAccount.array(),
        pagination: z.object({ total_items: z.number() }),
      }),
      "access",
    ),
  detail: (id: string) =>
    request(
      { url: "/auth/admins/" + encodeURIComponent(id) },
      directoryAccount,
      "access",
    ),
  create: (email: string, password: string, roles: StaffRole[]) =>
    request(
      { url: "/auth/admins", method: "POST", data: { email, password, roles } },
      z.object({ id: z.uuid(), email: z.email(), roles: staffRole.array() }),
      "access",
      false,
    ),

  roles: () =>
    request({ url: "/auth/admins/roles" }, roleOption.array(), "access"),
};

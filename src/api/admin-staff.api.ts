import { z } from "zod";
import { request } from "./client";

// Assignable business roles from the AdminAccountRequest contract.
export const staffRole = z.enum([
  "super_admin",
  "profile_review_admin",
  "operations_admin",
  "finance_admin",
  "policy_compliance_admin",
]);
const roleOption = z.object({
  code: staffRole,
  name_en: z.string(),
  name_ar: z.string(),
});
export type StaffRole = z.infer<typeof staffRole>;
export type RoleOption = z.infer<typeof roleOption>;

const directoryAccount = z.object({
  id: z.uuid(),
  email: z.email(),
  full_name_en: z.string().nullish(),
  full_name_ar: z.string().nullish(),
  roles: z.array(z.string()),
  account_status: z.string(),
  row_version: z.number().int(),
});
export type StaffAccount = z.infer<typeof directoryAccount>;
const pagination = z.object({ total_items: z.number() });
const historyEntry = z.object({
  action: z.string(),
  occurred_at: z.string(),
  actor_email: z.string().nullable(),
  previous_roles: z.string().array(),
  roles: z.string().array(),
  previous_status: z.string().nullable(),
  account_status: z.string(),
  reason: z.string().nullable(),
});
export type HistoryEntry = z.infer<typeof historyEntry>;
export function accountApi(worker: boolean) {
  const base = worker ? "/admin/worker-accounts" : "/auth/admins";
  const path = (id: string) => base + "/" + encodeURIComponent(id);
  return {
    list: (
      search: string,
      page: number,
      page_size: number,
      status?: string,
      role?: string,
    ) =>
      request(
        {
          url: base,
          params: {
            search: search.trim() || undefined,
            page,
            page_size,
            status: status || undefined,
            role: worker ? undefined : role || undefined,
          },
        },
        z.object({ items: directoryAccount.array(), pagination }),
        "access",
      ),
    detail: (id: string) =>
      request({ url: path(id) }, directoryAccount, "access"),
    history: (id: string, page: number) =>
      request(
        { url: path(id) + "/history", params: { page, page_size: 20 } },
        z.object({ items: historyEntry.array(), pagination }),
        "access",
      ),
    access: (
      id: string,
      enabled: boolean,
      reason: string,
      row_version: number,
    ) =>
      request(
        {
          url: path(id) + "/access",
          method: "PATCH",
          data: { enabled, reason, row_version },
        },
        directoryAccount,
        "access",
        false,
      ),
  };
}
export const staffApi = {
  ...accountApi(false),
  replaceRoles: (id: string, roles: StaffRole[], row_version: number) =>
    request(
      {
        url: "/auth/admins/" + encodeURIComponent(id) + "/roles",
        method: "PATCH",
        data: { roles, row_version },
      },
      directoryAccount,
      "access",
      false,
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

export const dashboard = () =>
  request(
    { url: "/admin/dashboard" },
    z.object({
      registrations: z.number().optional(),
      pending_profile_reviews: z.number().optional(),
      pending_role_reviews: z.number().optional(),
      published_jobs: z.number().optional(),
      applications: z.number().optional(),
      payment_records: z.number().optional(),
      draft_policies: z.number().optional(),
      staffing: z
        .object({
          required_slots: z.number(),
          assigned_slots: z.number(),
          pending_slots: z.number(),
        })
        .optional(),
    }),
    "access",
  );

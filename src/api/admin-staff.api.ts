import { z } from "zod";
import { request } from "./client";

// Assignable business roles from the AdminAccountRequest contract.
export const staffRole = z.enum([
  "super_admin", "profile_review_admin", "operations_admin", "finance_admin", "policy_compliance_admin",
]);
const roleOption = z.object({ code: staffRole, name_en: z.string(), name_ar: z.string() });
const account = z.object({ id: z.uuid(), email: z.email(), role: staffRole });
export type StaffRole = z.infer<typeof staffRole>;
export type RoleOption = z.infer<typeof roleOption>;

export const staffApi = {
  roles: () => request({ url: "/auth/admins/roles" }, roleOption.array(), "access"),
  create: (email: string, password: string, role: StaffRole) =>
    request({ url: "/auth/admins", method: "POST", data: { email, password, role } }, account, "access", false),
};

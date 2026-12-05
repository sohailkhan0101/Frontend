import type {
  RoleOption,
  StaffAccount,
  HistoryEntry,
} from "../../api/admin-staff.api";
import { ApiError } from "../../api/client";
const previewRoles: RoleOption[] = [
  { code: "super_admin", name_en: "Super Admin", name_ar: "المسؤول الأعلى" },
  {
    code: "profile_review_admin",
    name_en: "Profile Review Admin",
    name_ar: "مسؤول مراجعة الملفات",
  },
  {
    code: "operations_admin",
    name_en: "Operations Admin",
    name_ar: "مسؤول العمليات",
  },
  { code: "finance_admin", name_en: "Finance Admin", name_ar: "مسؤول المالية" },
  {
    code: "policy_compliance_admin",
    name_en: "Policy/Compliance Admin",
    name_ar: "مسؤول السياسات والامتثال",
  },
];

const accounts: StaffAccount[] = [
  ...previewRoles.map((r, index) => ({
    email: "staff" + (index + 1) + "@example.test",
    roles: [r.code],
  })),
  {
    email: "noura@example.test",
    roles: ["user"],
    full_name_en: "Noura Ali",
    full_name_ar: "نورة علي",
  },
].map((row, index) => ({
  ...row,
  id: "00000000-0000-4000-a000-" + String(index + 1).padStart(12, "0"),
  account_status: "active",
  row_version: 1,
}));
const history = new Map<string, HistoryEntry[]>();
export function sampleAccounts(
  path: string,
  method: string,
  params: Record<string, string>,
  body: Partial<StaffAccount> & { reason?: string; enabled?: boolean },
) {
  if (path === "/auth/admins/roles") return previewRoles;
  const worker = path.startsWith("/admin/worker-accounts");
  const [, id, action] = path
    .replace(worker ? "/admin/worker-accounts" : "/auth/admins", "")
    .split("/");
  if (!id) {
    if (method === "POST" && body.email && body.roles) {
      if (accounts.some((r) => r.email === body.email))
        throw new ApiError("duplicate_account", 409);
      const row = {
        id: crypto.randomUUID(),
        email: body.email,
        roles: body.roles,
        row_version: 1,
        account_status: "active",
      };
      accounts.push(row);
      return row;
    }
    const rows = accounts.filter(
      (r) =>
        r.roles.includes("user") === worker &&
        (!params.search ||
          [r.email, r.full_name_ar, r.full_name_en].some((v) =>
            v?.toLowerCase().includes(params.search.toLowerCase()),
          )) &&
        (!params.status || params.status === r.account_status) &&
        (!params.role || r.roles.includes(params.role)),
    );
    const size = Number(params.page_size || 20),
      offset = (Number(params.page || 1) - 1) * size;
    return {
      items: rows.slice(offset, offset + size),
      pagination: { total_items: rows.length },
    };
  }
  const row = accounts.find(
    (r) => r.id === id && r.roles.includes("user") === worker,
  );
  if (!row) throw new ApiError("missing_account", 404);
  if (action === "history")
    return {
      items: (history.get(id) ?? []).slice(
        (Number(params.page || 1) - 1) * 20,
        Number(params.page || 1) * 20,
      ),
      pagination: { total_items: history.get(id)?.length ?? 0 },
    };
  if (method === "PATCH") {
    if (row.row_version !== body.row_version)
      throw new ApiError("version_conflict", 409);
    const previous_status = row.account_status,
      previous_roles = row.roles;
    if (action === "roles" && body.roles) row.roles = body.roles;
    if (action === "access")
      row.account_status = body.enabled ? "active" : "suspended";
    row.row_version++;
    history.set(id, [
      {
        action:
          action === "roles"
            ? "roles_changed"
            : worker
              ? body.enabled
                ? "worker_restored"
                : "worker_suspended"
              : body.enabled
                ? "staff_reactivated"
                : "staff_deactivated",
        occurred_at: new Date().toISOString(),
        actor_email: "admin@example.test",
        previous_roles,
        previous_status,
        roles: row.roles,
        account_status: row.account_status,
        reason: body.reason ?? null,
      },
      ...(history.get(id) ?? []),
    ]);
  }
  return { ...row };
}

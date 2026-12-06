export type AdminIdentity = {
  id: string;
  roles: string[];
  permissions: string[];
};
const sectionPermissions: Record<string, string[]> = {
  staff: ["user.admin_manage"],
  workers: ["worker.access_manage"],
  taxonomy: ["taxonomy.view", "taxonomy.manage"],
  reviews: ["profile.review", "role.review"],
  "events-jobs": ["job.manage", "job.publish"],
  applications: ["application.review","application.select","invitation.send"],
  assignments: ["assignment.manage"],
  assessments: ["rating.read", "rating.write"],
  payments: ["payment.read"],
  reports: ["operational_report.read", "payment.read"],
  policies: ["policy.manage", "policy.publish","consent.read"],
  "privacy-cases":["privacy_request.manage"], "retention-rules":["privacy_request.manage"], "record-holds":["privacy_request.manage"],
  "master-data": ["reference_data.manage"],
  forms: ["form.manage", "form.publish"],
};
export function allowsSection(viewer: AdminIdentity, section: string) {
  if (section === "staff" && !viewer.roles.includes("super_admin"))
    return false;
  return !!sectionPermissions[section]?.some((permission) =>
    viewer.permissions.includes(permission),
  );
}

export const previewAdmin: AdminIdentity = {
  id: "preview-admin",
  roles: ["super_admin"],
  permissions: [...new Set(Object.values(sectionPermissions).flat()), "operational_report.export","bank.read", "payment.record", "payment.void", "payment.export", "application.select"],
};

import { z } from "zod";
// Response shapes from the project OpenAPI contract.
export const Notice = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  entity_type: z.union([z.string(), z.null()]),
  entity_id: z.union([z.string(), z.null()]),
  internal_path: z.union([z.string(), z.null()]),
  created_at: z.string(),
  read_at: z.union([z.string(), z.null()]),
});
export const LookupOption = z.object({
  code: z.string(),
  name_en: z.string(),
  name_ar: z.string(),
});
export const PolicyLookups = z.object({
  document_types: LookupOption.array(),
  version_statuses: LookupOption.array(),
});
export const PolicyContent = z.object({
  document_id: z.string(),
  code: z.string(),
  document_type: z.string(),
  title_en: z.string(),
  title_ar: z.union([z.string(), z.null()]),
  requires_acceptance: z.boolean(),
  version_id: z.string(),
  version_label: z.string(),
  version_status: z.string(),
  effective_from: z.union([z.string(), z.null()]),
  effective_to: z.union([z.string(), z.null()]),
  change_summary: z.union([z.string(), z.null()]),
  published_at: z.union([z.string(), z.null()]),
  published_by_user_id: z.union([z.string(), z.null()]),
  row_version: z.number(),
  content: z.record(z.string(), z.unknown()),
});
export const PolicyVersion = z.object({
  document_id: z.string(),
  code: z.string(),
  document_type: z.string(),
  title_en: z.string(),
  title_ar: z.union([z.string(), z.null()]),
  requires_acceptance: z.boolean(),
  version_id: z.string(),
  version_label: z.string(),
  version_status: z.string(),
  effective_from: z.union([z.string(), z.null()]),
  effective_to: z.union([z.string(), z.null()]),
  change_summary: z.union([z.string(), z.null()]),
  published_at: z.union([z.string(), z.null()]),
  published_by_user_id: z.union([z.string(), z.null()]),
  row_version: z.number(),
});
export const PublishedPolicy = z.object({
  document_id: z.string(),
  code: z.string(),
  document_type: z.string(),
  title_en: z.string(),
  title_ar: z.union([z.string(), z.null()]),
  required_action: z.union([z.string(), z.null()]),
  version_id: z.string(),
  version_label: z.string(),
  effective_from: z.union([z.string(), z.null()]),
  change_summary: z.union([z.string(), z.null()]),
});
export const PublishedContent = z.object({
  document_id: z.string(),
  code: z.string(),
  document_type: z.string(),
  title_en: z.string(),
  title_ar: z.union([z.string(), z.null()]),
  required_action: z.union([z.string(), z.null()]),
  version_id: z.string(),
  version_label: z.string(),
  effective_from: z.union([z.string(), z.null()]),
  change_summary: z.union([z.string(), z.null()]),
  locale: z.string(),
  content: z.record(z.string(), z.unknown()),
});
export const Choice = z.object({
  id: z.string(),
  code: z.string(),
  name_en: z.string(),
  name_ar: z.string(),
  description_en: z.string(),
  description_ar: z.union([z.string(), z.null()]),
  is_required_for_onboarding: z.boolean(),
  can_be_withdrawn: z.boolean(),
  is_active: z.boolean(),
  row_version: z.number(),
  current_event_id: z.union([z.string(), z.null()]),
  decision: z.union([z.string(), z.null()]),
  needs_renewal: z.boolean(),
});
export const PolicyState = z.object({
  outstanding_documents: PublishedPolicy.array(),
  consent_purposes: Choice.array(),
});
export const HistoryEntry = z.object({
  id: z.string(),
  user_id: z.string(),
  version_id: z.union([z.string(), z.null()]),
  purpose_id: z.union([z.string(), z.null()]),
  action: z.string(),
  locale: z.string(),
  occurred_at: z.string(),
  evidence: z.record(z.string(), z.unknown()),
});
export const UserOption = z.object({
  user_id: z.string(),
  email: z.string(),
  full_name_en: z.union([z.string(), z.null()]),
  full_name_ar: z.union([z.string(), z.null()]),
});
export const Purpose = z.object({
  id: z.string(),
  code: z.string(),
  name_en: z.string(),
  name_ar: z.string(),
  description_en: z.string(),
  description_ar: z.union([z.string(), z.null()]),
  is_required_for_onboarding: z.boolean(),
  can_be_withdrawn: z.boolean(),
  is_active: z.boolean(),
  row_version: z.number(),
});
export const PrivacyOption = z.object({
  id: z.string(),
  code: z.string(),
  name_en: z.string(),
  name_ar: z.union([z.string(), z.null()]),
});
export const Person = z.object({ id: z.string(), email: z.string() });
export const CaseAction = z.object({
  action_type: z.string(),
  action_status: z.string(),
  performed_by: z.union([Person, z.null()]),
  performed_at: z.string(),
  note: z.union([z.string(), z.null()]),
  assignee: z.union([Person, z.null()]).optional(),
  due_at: z.union([z.string(), z.null()]).optional(),
});
export const Transition = z.object({
  from_status: z.union([z.string(), z.null()]),
  to_status: z.string(),
  changed_by: z.union([Person, z.null()]),
  changed_at: z.string(),
});
export const AdminDetail = z.object({
  id: z.string(),
  request_number: z.string(),
  request_type: PrivacyOption,
  request_status: z.string(),
  received_at: z.string(),
  due_at: z.union([z.string(), z.null()]),
  extended_due_at: z.union([z.string(), z.null()]),
  completed_at: z.union([z.string(), z.null()]),
  overdue: z.boolean(),
  row_version: z.number(),
  details: z.union([z.string(), z.null()]),
  resolution: z.union([z.string(), z.null()]),
  requester: Person,
  assignee: z.union([Person, z.null()]),
  identity_verified_at: z.union([z.string(), z.null()]),
  extension_reason: z.union([z.string(), z.null()]),
  actions: CaseAction.array(),
  status_history: Transition.array(),
});
export const AdminCase = z.object({
  id: z.string(),
  request_number: z.string(),
  request_type: PrivacyOption,
  request_status: z.string(),
  received_at: z.string(),
  due_at: z.union([z.string(), z.null()]),
  extended_due_at: z.union([z.string(), z.null()]),
  completed_at: z.union([z.string(), z.null()]),
  overdue: z.boolean(),
  row_version: z.number(),
  requester: Person,
  assignee: z.union([Person, z.null()]),
});
export const WorkerDetail = z.object({
  id: z.string(),
  request_number: z.string(),
  request_type: PrivacyOption,
  request_status: z.string(),
  received_at: z.string(),
  due_at: z.union([z.string(), z.null()]),
  extended_due_at: z.union([z.string(), z.null()]),
  completed_at: z.union([z.string(), z.null()]),
  overdue: z.boolean(),
  row_version: z.number(),
  details: z.union([z.string(), z.null()]),
  resolution: z.union([z.string(), z.null()]),
});
export const Case = z.object({
  id: z.string(),
  request_number: z.string(),
  request_type: PrivacyOption,
  request_status: z.string(),
  received_at: z.string(),
  due_at: z.union([z.string(), z.null()]),
  extended_due_at: z.union([z.string(), z.null()]),
  completed_at: z.union([z.string(), z.null()]),
  overdue: z.boolean(),
  row_version: z.number(),
});
export const CaseLookups = z.object({
  request_types: PrivacyOption.array(),
  statuses: z.string().array(),
  outcomes: z.string().array(),
  action_statuses: z.string().array(),
});
export const RetentionOptions = z.object({
  personal_data_categories: PrivacyOption.array(),
  processing_activities: PrivacyOption.array(),
  disposal_methods: z.string().array(),
  hold_target_types: z.string().array(),
  hold_statuses: z.string().array(),
});
export const Rule = z.object({
  id: z.string(),
  code: z.string(),
  personal_data_category: z.union([PrivacyOption, z.null()]),
  processing_activity: z.union([PrivacyOption, z.null()]),
  retention_trigger: z.string(),
  retention_period_days: z.union([z.number(), z.null()]),
  disposal_method: z.string(),
  legal_exception_notes: z.union([z.string(), z.null()]),
  effective_from: z.union([z.string(), z.null()]),
  effective_to: z.union([z.string(), z.null()]),
  is_active: z.boolean(),
  row_version: z.number(),
});
export const TargetOption = z.object({
  id: z.string(),
  reference: z.string(),
  worker_email: z.string(),
  created_at: z.string(),
});
export const Hold = z.object({
  id: z.string(),
  target_table: z.string(),
  target_record_id: z.string(),
  reason: z.string(),
  status: z.string(),
  placed_by: z.union([Person, z.null()]),
  placed_at: z.string(),
  expires_at: z.union([z.string(), z.null()]),
  released_by: z.union([Person, z.null()]),
  released_at: z.union([z.string(), z.null()]),
  release_reason: z.union([z.string(), z.null()]),
  row_version: z.number(),
});
export const StatusCount = z.object({
  group: z.string(),
  status: z.string(),
  count: z.number(),
});
export const JobCoverage = z.object({
  job_opportunity_id: z.string(),
  job_code: z.string(),
  title_en: z.union([z.string(), z.null()]),
  title_ar: z.union([z.string(), z.null()]),
  schedule_mode: z.string(),
  distinct_assigned_workers: z.number(),
  required_slots: z.number(),
  assigned_slots: z.number(),
  pending_slots: z.number(),
});
export const ShiftCoverage = z.object({
  job_opportunity_id: z.string(),
  job_shift_occurrence_id: z.string(),
  name_en: z.string(),
  name_ar: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.string(),
  headcount_required: z.number(),
  assigned_count: z.number(),
  pending_count: z.number(),
  available_count: z.number(),
  coverage_label: z.string(),
});
export const OperationalReport = z.object({
  distinct_assigned_workers: z.number(),
  status_counts: StatusCount.array(),
  jobs: JobCoverage.array(),
  shifts: ShiftCoverage.array(),
});

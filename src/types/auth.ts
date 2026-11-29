import { z } from "zod";

export const verificationSchema = z.object({
  email_verified: z.boolean(),
  phone_verified: z.boolean(),
  verification_complete: z.boolean(),
  account_status: z.string(),
});
export const registrationSchema = z.object({
  registration_token: z.string().min(1),
  expires_in: z.number().positive(),
  account_status: z.string(),
  email: z.string(),
  phone_e164: z.string().nullable(),
  verification_complete: z.boolean(),
  onboarding_session_id: z.string(),
});
export const contactsSchema = z.object({
  email: z.string(),
  phone_e164: z.string().nullable(),
  email_verified: z.boolean(),
  phone_verified: z.boolean(),
  verification_complete: z.boolean(),
  email_otp_required: z.boolean(),
});
export const dispatchSchema = z.object({
  message: z.string(),
  destination_masked: z.string().nullable().optional(),
  expires_in: z.number().nullable().optional(),
  resend_after: z.number().nullable().optional(),
});
export const accessSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.literal("bearer"),
  expires_in: z.number().positive(),
  session_expires_at: z.string(),
  must_change_password: z.boolean(),
  account_status: z.string(),
});
export const currentUserSchema = z.object({
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
  id: z.string(),
  email: z.string(),
  phone_e164: z.string().nullable(),
  account_status: z.string(),
  preferred_locale: z.string(),
  email_verified_at: z.string().nullable(),
  phone_verified_at: z.string().nullable(),
  must_change_password: z.boolean(),
  session_id: z.string(),
  session_expires_at: z.string(),
});
export const progressSchema = z.object({
  session_id: z.string(),
  status: z.string(),
  current_step: z.string().nullable(),
  email: z.string(),
  phone_e164: z.string().nullable(),
  email_verified: z.boolean(),
  phone_verified: z.boolean(),
  verification_complete: z.boolean(),
  submitted_at: z.string().nullable(),
  steps: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      order: z.number(),
      is_required: z.boolean(),
      status: z.enum(["not_started", "in_progress", "completed", "reopened"]),
    }),
  ),
});
export type Registration = z.infer<typeof registrationSchema>;
export type Contacts = z.infer<typeof contactsSchema>;
export type Verification = z.infer<typeof verificationSchema>;
export type Progress = z.infer<typeof progressSchema>;

import { z } from "zod";
import { request } from "./client";
import { progressSchema } from "../types/auth";
import {
  workerSchema,
  identitySchema,
  healthSchema,
  documentSchema,
} from "../types/worker";
import { workPreferenceSchema } from "./work-preferences.api";
import { educationSchema, languageSchema } from "./skills.api";
import { bankSchema } from "./payment.api";
export const reviewSchema = z.object({
  progress: progressSchema,
  personal_details: workerSchema.nullable(),
  identity_document: identitySchema.nullable(),
  health_declaration: healthSchema.nullable(),
  role_preference: workPreferenceSchema.nullable(),
  educations: z.array(educationSchema),
  languages: z.array(languageSchema),
  documents: z.array(documentSchema),
  bank_account: bankSchema.nullable(),
  editable: z.boolean(),
  can_submit: z.boolean(),
  issues: z.array(
    z.object({
      loc: z.array(z.union([z.string(), z.number()])).nullish(),
      msg: z.string(),
      type: z.string().nullish(),
    }),
  ),
});
export type RegistrationReview = z.infer<typeof reviewSchema>;
export const onboardingApi = {
  review: () =>
    request({ url: "/onboarding/me/review" }, reviewSchema, "access"),
  submit: () =>
    request(
      { url: "/onboarding/me/submit", method: "POST" },
      z.object({
        session_id: z.uuid(),
        worker_profile_id: z.uuid(),
        status: z.literal("submitted"),
        submitted_at: z.string(),
        message: z.string(),
      }),
      "access",
    ),
};

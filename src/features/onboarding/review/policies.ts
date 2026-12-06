import { z } from "zod";
import { request } from "../../../api/client";

const document = z.object({
  version_id: z.string(),
  document_type: z.string(),
  title_en: z.string(),
  title_ar: z.string().nullish(),
  required_action: z.string().nullable(),
});
export const policyState = () =>
  request(
    { url: "/workers/me/policies" },
    z.object({
      outstanding_documents: document.array(),
      consent_purposes: z.array(
        z.object({
          id: z.string(),
          code: z.string(),
          row_version: z.number(),
          current_event_id: z.string().nullable(),
          decision: z.string().nullable(),
          needs_renewal: z.boolean(),
          is_required_for_onboarding: z.boolean(),
        }),
      ),
    }),
    "access",
  );
export type PolicyState = Awaited<ReturnType<typeof policyState>>;
export const publishedPolicies = () =>
  request({ url: "/policies" }, document.array(), "public");
export const policyText = (version: string, locale: string) =>
  request(
    {
      url: "/policies/versions/" + encodeURIComponent(version),
      params: { locale },
    },
    z.object({
      content: z.unknown(),
      title_en: z.string(),
      title_ar: z.string().nullish(),
    }),
    "public",
  );
export function acceptDocument(
  doc: PolicyState["outstanding_documents"][number],
  locale: string,
) {
  return request(
    {
      url:
        "/workers/me/policies/" +
        encodeURIComponent(doc.version_id) +
        "/acceptance",
      method: "POST",
      data: { locale, action: doc.required_action },
    },
    z.unknown(),
    "access",
    false,
  );
}
export function grantConsent(
  purpose: PolicyState["consent_purposes"][number],
  locale: string,
) {
  return request(
    {
      url:
        "/workers/me/consent-purposes/" +
        encodeURIComponent(purpose.id) +
        "/decisions",
      method: "POST",
      data: {
        locale,
        decision: "granted",
        previous_event_id: purpose.current_event_id,
        row_version: purpose.row_version,
      },
    },
    z.unknown(),
    "access",
    false,
  );
}
export const coveredDocument = (type: string) =>
  ["terms_of_use", "privacy_notice", "privacy_policy"].includes(type);

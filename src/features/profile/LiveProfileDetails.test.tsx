import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LiveProfileDetails, loadDisplayReferences } from "./LiveProfileDetails";
import { reviewSchema } from "../../api/onboarding.api";
import { documentsApi } from "../../api/documents.api";
import { referenceDataApi } from "../../api/reference-data.api";
import { skillsApi } from "../../api/skills.api";
import { messages } from "../../i18n/messages";

const preferences = vi.hoisted(() => ({ locale: "en" }));
vi.mock("../../stores/preferences", () => ({
  usePreferences: () => ({
    locale: preferences.locale,
    t: (key: keyof typeof messages) => messages[key][preferences.locale === "ar" ? 1 : 0],
  }),
}));
afterEach(() => vi.restoreAllMocks());

it.each(["en", "ar"])("resolves saved credential types after submission in %s, one record per row", async (locale) => {
  preferences.locale = locale;
  const types = [
    { code: "resume", name_en: "Resume", name_ar: "السيرة الذاتية" },
    { code: "certificate", name_en: "Certification", name_ar: "شهادة" },
    { code: "accreditation", name_en: "Accreditation", name_ar: "اعتماد" },
  ].map((type, index) => ({
    ...type,
    id: `00000000-0000-4000-8000-00000000000${index}`,
    allowed_mime_types: ["application/pdf"], max_size_bytes: 1000, requires_expiry: false,
  }));
  const data = reviewSchema.parse({
    progress: {
      session_id: "test", status: "submitted", current_step: null,
      email: "test@example.com", phone_e164: null,
      email_verified: true, phone_verified: true, verification_complete: true,
      submitted_at: "2026-09-12T00:00:00Z", steps: [],
    },
    personal_details: null, identity_document: null, health_declaration: null,
    role_preference: null, bank_account: null, educations: [], languages: [],
    editable: false, can_submit: false, issues: [],
    documents: [types[2], types[0], types[1]].map((type, index) => ({
      id: `10000000-0000-4000-8000-00000000000${index}`,
      document_type_id: type.id, file_status: "uploaded",
      original_filename: `document-${index}.pdf`, mime_type: "application/pdf",
      size_bytes: 10, uploaded_at: "2026-09-12T00:00:00Z",
      issued_on: null, expires_on: null, row_version: 1,
    })),
  });
  vi.spyOn(referenceDataApi, "countries").mockResolvedValue({ countries: [] });
  vi.spyOn(skillsApi, "levels").mockResolvedValue({ education_levels: [] });
  const lookup = vi.spyOn(documentsApi, "types").mockResolvedValue({ document_types: types });
  const references = await loadDisplayReferences(data);
  expect(lookup).toHaveBeenCalledOnce();
  const html = renderToStaticMarkup(
    <LiveProfileDetails data={data} references={references} onError={() => {}} />,
  );
  const records = html.split('class="profile-record"').slice(1);
  expect(records).toHaveLength(3);
  data.documents.forEach((document, index) => {
    const type = types.find((item) => item.id === document.document_type_id)!;
    expect(records[index]).toContain(locale === "ar" ? type.name_ar : type.name_en);
    expect(records[index]).toContain(document.original_filename);
    expect(records[index]).not.toContain(locale === "ar" ? messages.issueDate[1] : messages.issueDate[0]);
  });
});

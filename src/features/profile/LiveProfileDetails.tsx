import { inProfileSection, type ProfileSection } from "./CandidateProfile";
import { ReviewSectionHeading } from "./ReviewSectionHeading";
import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Card, Button } from "../../components/ui/primitives";
import { usePreferences } from "../../stores/preferences";
import type { MessageKey } from "../../i18n/messages";
import type { RegistrationReview } from "../../api/onboarding.api";
import { referenceDataApi } from "../../api/reference-data.api";
import { skillsApi, type Lookup } from "../../api/skills.api";
import { roleText } from "../../api/taxonomy.api";
import { documentsApi } from "../../api/documents.api";
import { downloadFilename } from "../../utils/document-display";
import { DocumentPreviewRow } from "./DocumentPreviewRow";
export async function loadDisplayReferences(review: RegistrationReview) {
  const person = review.personal_details;
  const [countries, levels, regions, cities, documentTypes] = await Promise.all([
    referenceDataApi.countries(),
    skillsApi.levels(),
    person
      ? referenceDataApi.regions(person.residence_country_id)
      : Promise.resolve({ regions: [] }),
    person
      ? referenceDataApi.cities(person.residence_country_id, person.region_id)
      : Promise.resolve({ cities: [] }),
    documentsApi.types(),
  ]);
  return [
    ...countries.countries,
    ...levels.education_levels,
    ...regions.regions,
    ...cities.cities,
    ...documentTypes.document_types,
  ];
}
export function LiveProfileDetails({
  data,
  references,
  onEdit,
  sectionFilter,
  onError,
  review = false,
}: {
  data: RegistrationReview;
  references: Pick<Lookup, "id" | "name_en" | "name_ar">[];
  sectionFilter?: ProfileSection;
  onEdit?: (path: string) => void;
  onError: (error: unknown) => void;
  review?: boolean;
}) {
  const { t, locale } = usePreferences();
  const text = (item?: { name_en: string; name_ar: string | null }) =>
    item
      ? locale === "ar"
        ? item.name_ar || item.name_en
        : item.name_en
      : t("missing");
  const ref = (id?: string | null) =>
    text(references.find((item) => item.id === id));
  const row = (label: MessageKey, value: ReactNode) => (
    <div className="review-row">
      <dt>{t(label)}</dt>
      <dd>
        <bdi>{value ?? t("missing")}</bdi>
      </dd>
    </div>
  );
  const section = (label: MessageKey, path: string, content: ReactNode) => !inProfileSection(label, sectionFilter) ? null : (
    <Card className={`detail-section-${label}`}>
      <div className="section-title">
        <ReviewSectionHeading label={label} />
        {onEdit && (
          <Button
            variant="ghost"
            aria-label={`${t("edit")} ${t(label)}`}
            onClick={() => onEdit(path)}
          >
            <Pencil size={14} />
            {t("edit")}
          </Button>
        )}
      </div>
      <dl>{content}</dl>
    </Card>
  );
  const docRow = (
    label: MessageKey,
    id?: string | null,
    missingLabel: MessageKey = "missing",
  ) => {
    const doc = data.documents.find((item) => item.id === id);
    if (!doc) return row(label, t(missingLabel));
    return (
      <DocumentPreviewRow
        key={doc.id}
        label={label}
        fileName={doc.original_filename}
        fileSize={doc.size_bytes}
        mimeType={doc.mime_type}
        loadBlob={async () => {
          const { blob, disposition } = await documentsApi.download(doc.id);
          return {
            blob,
            filename: downloadFilename(disposition, doc.original_filename),
          };
        }}
        onError={onError}
      />
    );
  };
  const p = data.personal_details,
    h = data.health_declaration,
    i = data.identity_document,
    w = data.role_preference,
    b = data.bank_account;
  const linked = new Set([
    h?.disability_report_document_id,
    h?.chronic_condition_report_document_id,
    b?.iban_certificate_document_id,
  ]);
  const docs = data.documents.filter((doc) => !linked.has(doc.id));
  return (
    <div className={review || onEdit ? "review-details" : "profile-details"}>
      {section(
        "about",
        "/onboarding/personal",
        <>
          {row("fullNameEn", p?.full_name_en)}
          {row("fullNameAr", p?.full_name_ar)}
          {row("email", data.progress.email)}
          {row("phone", data.progress.phone_e164)}
          {row("birth", p?.date_of_birth)}
          {row("gender", p ? t(p.gender === "Male" ? "male" : "female") : null)}
          {row("nationality", ref(p?.nationality_country_id))}
          {row("residence", ref(p?.residence_country_id))}
          {row("region", ref(p?.region_id))}
          {row("city", ref(p?.city_id))}
          {row("height", p ? `${p.height} ${t("cm")}` : null)}
          {row("weight", p ? `${p.weight} ${t("kg")}` : null)}
        </>,
      )}
      {section(
        "identityShort",
        "/onboarding/personal#identity",
        <>
          {row(
            "identity",
            i
              ? locale === "ar"
                ? i.identity_type_name_ar || i.identity_type_name_en
                : i.identity_type_name_en
              : null,
          )}
          {row("idNumber", i?.document_number_masked)}
        </>,
      )}
      {section(
        "healthShort",
        "/onboarding/personal#health",
        <>
          {row("disability", h ? t(h.has_disability ? "yes" : "no") : null)}
          {h?.has_disability &&
            docRow("disabilityReport", h.disability_report_document_id)}
          {row("chronic", h ? t(h.has_chronic_condition ? "yes" : "no") : null)}
          {h?.has_chronic_condition &&
            docRow("chronicReport", h.chronic_condition_report_document_id)}
        </>,
      )}
      {section(
        "work",
        "/onboarding/work",
        <>
          {row("roleSelected", w ? roleText(w.role, locale).name : null)}
          {row(
            "experience",
            w?.experience_years == null
              ? t("missing")
              : `${w.experience_years} ${t("years")}`,
          )}
        </>,
      )}
      {section(
        "qualifications",
        "/onboarding/work#education",
        data.educations.length
          ? data.educations.map((e) => (
              <div key={e.id} className="profile-record">
                {row("educationLevel", ref(e.education_level_id))}
              </div>
            ))
          : row("educationLevel", t("missing")),
      )}
      {section(
        "credentials",
        "/onboarding/work#credentials",
        docs.length
          ? docs.map((doc) => (
              <div key={doc.id} className="profile-record">
                {row("documentType", ref(doc.document_type_id))}
                <DocumentPreviewRow
                  label="documentFile"
                  fileName={doc.original_filename}
                  fileSize={doc.size_bytes}
                  mimeType={doc.mime_type}
                  loadBlob={async () => {
                    const { blob, disposition } = await documentsApi.download(doc.id);
                    return {
                      blob,
                      filename: downloadFilename(disposition, doc.original_filename),
                    };
                  }}
                  onError={onError}
                />
              </div>
            ))
          : row("credentials", t("noDocuments")),
      )}
      {section(
        "languages",
        "/onboarding/work#languages",
        data.languages.length
          ? data.languages.map((lang) => (
              <div key={lang.id} className="profile-record">
                {row("spokenLanguage", text(lang.language))}
                {row(
                  "proficiency",
                  t(
                    lang.proficiency_level === "fluent_native"
                      ? "fluent"
                      : lang.proficiency_level,
                  ),
                )}
              </div>
            ))
          : row("languages", t("missing")),
      )}
      {section(
        "payment",
        "/onboarding/payment",
        <>
          {row("bankName", b?.bank_name)}
          {row("holder", b?.account_holder_name_masked)}
          {row("iban", b?.iban_masked)}
          {docRow("ibanCertificate", b?.iban_certificate_document_id)}
        </>,
      )}
    </div>
  );
}

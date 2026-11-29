import { displayDate } from "../../utils/date-format";
import { inProfileSection, type ProfileSection } from "./CandidateProfile";
import { ReviewSectionHeading } from "./ReviewSectionHeading";
import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Card, Button } from "../../components/ui/primitives";
import { usePreferences } from "../../stores/preferences";
import { usePreview } from "../../development/PreviewContext";
import { ALL_TAXONOMY_ROLES } from "../onboarding/work-role/taxonomyRolesData";
import { roles } from "../../development/fixtures";
import { messages, type MessageKey } from "../../i18n/messages";
import type { ScreenId } from "../../development/screens";
import { legacyScreens } from "../../development/screens";
import { DocumentPreviewRow } from "./DocumentPreviewRow";
export function ProfileDetails({
  onEdit,
  sectionFilter,
}: {
  sectionFilter?: ProfileSection;
  onEdit?: (screen: ScreenId, section?: string) => void;
}) {
  const { t, locale } = usePreferences();
  const p = usePreview();
  const v = p.values;
  function value(key: string, localized = false) {
    const raw = v[key];
    if (key === "birth" && raw) return displayDate(raw);
    const locationLabel = v[`${key}Label${locale === "ar" ? "Ar" : "En"}`];
    if (localized && raw && locationLabel) return locationLabel;
    return raw
      ? localized && raw in messages
        ? t(raw as MessageKey)
        : raw
      : t("missing");
  }
  function row(label: MessageKey, content: ReactNode) {
    return (
      <div className="review-row">
        <dt>{t(label)}</dt>
        <dd>
          <bdi>{content}</bdi>
        </dd>
      </div>
    );
  }
  const previewDocRow = (
    label: MessageKey,
    file?: File | { name: string; size?: number } | null,
    missingLabel: MessageKey = "missing",
  ) => {
    if (!file) {
      return row(label, t(missingLabel));
    }
    return (
      <DocumentPreviewRow
        label={label}
        fileName={file.name}
        blob={file instanceof Blob ? file : undefined}
      />
    );
  };
  function section(
    label: MessageKey,
    target:
      | ScreenId
      | "identity"
      | "health"
      | "education"
      | "credentials"
      | "languages",
    children: ReactNode,
  ) {
    if (!inProfileSection(label, sectionFilter)) return null;
    const heading = label === "health" ? "healthShort" : label === "identity" ? "identityShort" : label;
    return (
      <Card className={`detail-section-${heading}`}>
        <div className="section-title">
          <ReviewSectionHeading label={heading} />
          {onEdit && (
            <Button
              variant="ghost"
              onClick={() => {
                const old = legacyScreens[target];
                onEdit(old?.screen ?? (target as ScreenId), old?.section);
              }}
              aria-label={`${t("edit")} ${t(label)}`}
            >
              <Pencil size={14} />
              {t("edit")}
            </Button>
          )}
        </div>
        <dl>{children}</dl>
      </Card>
    );
  }
  const selectedRole = previewRoleName(v.role, locale, t) || t("missing");
  return (
    <div className={onEdit ? "review-details" : "profile-details"}>
      {section(
        "about",
        "personal",
        <>
          {(
            ["fullNameEn", "fullNameAr", "email", "phone", "birth"] as const
          ).map((key) => (
            <div key={key}>{row(key, value(key))}</div>
          ))}
          {(
            ["gender", "nationality", "residence", "region", "city"] as const
          ).map((key) => (
            <div key={key}>{row(key, value(key, true))}</div>
          ))}
          {row("height", v.height ? `${v.height} ${t("cm")}` : t("missing"))}
          {row("weight", v.weight ? `${v.weight} ${t("kg")}` : t("missing"))}
        </>,
      )}
      {section(
        "identity",
        "identity",
        <>
          {row(
            "identity",
            v.identityType ? value("identityType", true) : t("nationalId"),
          )}
          {row(
            "idNumber",
            v.idNumber ? `•••• ${v.idNumber.slice(-4)}` : t("missing"),
          )}
        </>,
      )}
      {section(
        "health",
        "health",
        <>
          {row("disability", value("disability", true))}
          {v.disability === "yes" &&
            previewDocRow("disabilityReport", p.files.disabilityReport)}
          {row("chronic", value("chronic", true))}
          {v.chronic === "yes" &&
            previewDocRow("chronicReport", p.files.chronicReport)}
        </>,
      )}
      {section(
        "work",
        "work",
        <>
          {row("roleSelected", selectedRole)}
          {row(
            "experience",
            v.experience ? `${v.experience} ${t("years")}` : t("missing"),
          )}
          {row("preferredLocation", value("preferredLocation", true))}
          {row("preferredTime", value("preferredTime", true))}
        </>,
      )}
      {section(
        "qualifications",
        "education",
        p.educations.length
          ? p.educations.map((entry) => (
              <div key={entry.id}>
                {row(
                  "educationLevel",
                  entry.level ? t(entry.level) : t("missing"),
                )}
              </div>
            ))
          : row("educationLevel", t("missing")),
      )}
      {section(
        "credentials",
        "credentials",
        p.credentials.length
          ? p.credentials.map((entry) => (
              <div key={entry.id} className="profile-record">
                {row("documentType", t(entry.type as MessageKey))}
                {previewDocRow(
                  "credentials",
                  p.files[entry.id],
                  "noDocuments",
                )}
              </div>
            ))
          : row("credentials", t("noDocuments")),
      )}
      {section(
        "languages",
        "languages",
        p.languages.length
          ? p.languages.map((entry) => (
              <div key={entry.id} className="profile-record">
                {row(
                  "spokenLanguage",
                  entry.language ? t(entry.language) : t("missing"),
                )}
                {row(
                  "proficiency",
                  entry.proficiency ? t(entry.proficiency) : t("missing"),
                )}
              </div>
            ))
          : row("languages", t("missing")),
      )}
      {section(
        "payment",
        "payment",
        <>
          {row(
            "payment",
            t(v.paymentMethod === "cash" ? "cash" : "bankTransfer"),
          )}
          {v.paymentMethod !== "cash" && (
            <>
              {row("bankName", value("bankName"))}
              {row("holder", value("holder"))}
              {row("iban", v.iban ? `•••• ${v.iban.slice(-4)}` : t("missing"))}
              {previewDocRow("ibanCertificate", p.files.ibanCertificate)}
            </>
          )}
        </>,
      )}
    </div>
  );
}

export function previewRoleName(value: string, locale: string, t: (key: MessageKey) => string) {
  const role = ALL_TAXONOMY_ROLES.find(item => item.slug === value || item.id === value);
  if (role) return locale === "ar" ? role.name_ar || role.name_en : role.name_en;
  const sample = roles.find(item => item.value === value);
  return sample && t(sample.label);
}

import { OptionalSection } from "../../../components/forms/OptionalSection";
import { Languages } from "../languages/Languages";
import { EducationDocuments } from "../education-documents/EducationDocuments";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Sun, Moon } from "lucide-react";
import { PageHeading } from "../../../components/common/PageHeading";
import { Alert, Card, RadioCards } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import { usePreview } from "../../../development/PreviewContext";
import { Field, SelectField } from "../../../development/PreviewFields";
import { StepActions } from "../../../development/StepActions";
import { RolePicker } from "./RolePicker";
import { ALL_TAXONOMY_ROLES } from "./taxonomyRolesData";

const LEGACY_ROLE_MAP: Record<string, string> = {
  event: "event_coordinator",
  hospitality: "hospitality_host",
  data: "data_entry_clerk",
  guest: "guest_services_agent",
  logistics: "logistics_assistant",
  registration: "registration_ticketing_clerk",
};

export function WorkRole() {
  const { t } = usePreferences();
  const p = usePreview();
  const [search, setSearch] = useState("");
  const [params, setParams] = useSearchParams();
  const roleParam = params.get("role");

  useEffect(() => {
    if (roleParam && !p.values.role) p.set("role", roleParam);
  }, [roleParam, p]);

  const selection = LEGACY_ROLE_MAP[p.values.role] || p.values.role;
  const selected = ALL_TAXONOMY_ROLES.find(
    (role) => role.slug === selection || role.id === selection || role.profile_code === selection,
  ) ?? null;

  return (
    <>
      <PageHeading title={t("workSkillsTitle")} body={t("workSkillsBody")} />
      <RolePicker
        search={search}
        onSearch={setSearch}
        roles={ALL_TAXONOMY_ROLES}
        selected={selected}
        onSelect={(role) => {
          p.set("role", role?.slug ?? "");
          setSearch("");
          if (roleParam) {
            const next = new URLSearchParams(params);
            next.delete("role");
            setParams(next, { replace: true });
          }
        }}
        searchLocally
      />
      <Card>
        <div className="section-title">
          <h2>{t("work")}</h2>
        </div>
        <div className="form-grid">
          <Field
            name="experience"
            min={0}
            step="0.1"
            label="experience"
            type="number"
            inputMode="decimal"
            unit="years"
            optional
          />
          <SelectField
            name="preferredLocation"
            label="preferredLocation"
            options={["riyadh", "jeddah", "makkah"]}
          />
        </div>
        <RadioCards
          label={t("preferredTime")}
          value={p.values.preferredTime || ""}
          options={[
            { value: "morning", label: t("morning"), icon: <Sun size={20} /> },
            { value: "night", label: t("night"), icon: <Moon size={20} /> },
          ]}
          onChange={(value) => p.set("preferredTime", value)}
        />
      </Card>
      <Alert>{t("roleNote")}</Alert>
      <section className="skills-panel" id="languages">
        <div className="section-intro">
          <h2>{t("languages")}</h2>
          <p>{t("languagesCompactBody")}</p>
        </div>
        <div className="languages-section">
          <Languages draft={p} />
        </div>
      </section>
      <div className="optional-intro">
        <h2>{t("moreToShare")}</h2>
        <p>{t("optionalSkillsBody")}</p>
      </div>
      <OptionalSection
        id="education"
        title={t("qualifications")}
        body={t("educationCompactBody")}
        count={p.educations.length}
      >
        <EducationDocuments draft={p} />
      </OptionalSection>
      <OptionalSection
        id="credentials"
        title={t("credentials")}
        body={t("credentialsCompactBody")}
        count={p.credentials.length}
      >
        <EducationDocuments draft={p} documents />
      </OptionalSection>
      <StepActions disabled={!selected} to={selected?.slug==="data_entry_clerk"?"payment":"questionnaire"} />
    </>
  );
}

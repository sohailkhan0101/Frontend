import { OptionalSection } from "../../../components/forms/OptionalSection";
import { Languages } from "../languages/Languages";
import { EducationDocuments } from "../education-documents/EducationDocuments";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Sun, Moon } from "lucide-react";
import { PageHeading } from "../../../components/common/PageHeading";
import {
  Alert,
  Button,
  Card,
  RadioCards,
} from "../../../components/ui/primitives";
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
  const { t, locale } = usePreferences();
  const p = usePreview();
  const [search, setSearch] = useState("");
  const [params, setParams] = useSearchParams();
  const roleParam = params.get("role");

  useEffect(() => {
    if (roleParam && !p.values.role) p.set("role", roleParam);
  }, [roleParam, p]);

  const selection = LEGACY_ROLE_MAP[p.values.role] || p.values.role;
  const selected =
    ALL_TAXONOMY_ROLES.find(
      (role) =>
        role.slug === selection ||
        role.id === selection ||
        role.profile_code === selection,
    ) ?? null;

  const [phase, setPhase] = useState<"role" | "questions" | "preferences">(
    "role",
  );
  const ar = locale === "ar";
  const hasQuestions = !!selected && selected.slug !== "data_entry_clerk";
  const key = "preview-role-answer-" + selection;
  if (phase === "questions")
    return (
      <div className="form-stack">
        <PageHeading
          title={ar ? "أسئلة الدور" : "Role questions"}
          body={(ar ? selected?.name_ar : selected?.name_en) || ""}
        />
        <Card>
          <label>
            {ar
              ? "ما الخبرة التي لديك في هذا الدور؟"
              : "What experience do you have in this role?"}
            <textarea
              value={p.values[key] || ""}
              onChange={(e) => p.set(key, e.target.value)}
            />
          </label>
        </Card>
        <Button onClick={() => setPhase("preferences")}>{t("next")}</Button>
      </div>
    );
  return (
    <>
      <PageHeading title={t("workSkillsTitle")} body={t("workSkillsBody")} />
      {phase === "preferences" && (
        <div className="step-actions">
          <Button variant="ghost" onClick={() => setPhase("role")}>
            {ar ? "تعديل الدور" : "Edit role"}
          </Button>
          {hasQuestions && (
            <Button variant="secondary" onClick={() => setPhase("questions")}>
              {ar ? "تعديل إجابات الدور" : "Edit role answers"}
            </Button>
          )}
        </div>
      )}
      {phase === "role" && (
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
      )}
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
          {phase === "preferences" && (
            <SelectField
              name="preferredLocation"
              label="preferredLocation"
              options={["riyadh", "jeddah", "makkah"]}
            />
          )}
        </div>
        {phase === "preferences" && (
          <RadioCards
            label={t("preferredTime")}
            value={p.values.preferredTime || ""}
            options={[
              {
                value: "morning",
                label: t("morning"),
                icon: <Sun size={20} />,
              },
              { value: "night", label: t("night"), icon: <Moon size={20} /> },
            ]}
            onChange={(value) => p.set("preferredTime", value)}
          />
        )}
      </Card>
      {phase === "role" ? (
        <Button
          disabled={!selected}
          onClick={() => setPhase(hasQuestions ? "questions" : "preferences")}
        >
          {ar ? "حفظ الدور والمتابعة" : "Save role and continue"}
        </Button>
      ) : (
        <>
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
          <StepActions to="payment" />
        </>
      )}
    </>
  );
}

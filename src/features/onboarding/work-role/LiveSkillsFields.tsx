import { Plus, Trash2 } from "lucide-react";
import { Button, Card, Select } from "../../../components/ui/primitives";
import { OptionalSection } from "../../../components/forms/OptionalSection";
import { FileUpload } from "../../../components/forms/FileUpload";
import { documentFileHint } from "../../../utils/document-display";
import { usePreferences } from "../../../stores/preferences";
import { validReportFile } from "../personal-details/HealthReportUpload";
import type { SkillsState, SkillsErrors } from "./skills.service";
export function LiveSkillsFields({
  draft,
  changed,
  errors = {},
}: {
  draft: SkillsState;
  changed: (field?: string) => void;
  errors?: SkillsErrors;
}) {
  const { t, locale } = usePreferences();
  const name = (item?: { name_en: string; name_ar: string | null }) =>
    item
      ? locale === "ar"
        ? item.name_ar || item.name_en
        : item.name_en
      : t("select");
  if (!draft.languages.length) {
    draft.languages.push({
      key: crypto.randomUUID(),
      language: "",
      proficiency: "",
    });
  }

  return (
    <>
      <section id="languages" className="skills-panel">
        <div className="section-intro">
          <h2>{t("languages")}</h2>
          <p>{t("languagesCompactBody")}</p>
        </div>
        <div className="languages-section">
          {draft.languages.map((row, index) => (
            <Card key={row.key}>
              <div className="section-title">
                <h2>
                  {row.language
                    ? name(
                        draft.languageOptions.find(
                          (item) => item.id === row.language,
                        ),
                      )
                    : t("languageDetails")}
                </h2>
                {draft.languages.length > 1 && (
                  <Button
                    variant="ghost"
                    aria-label={`${t("remove")} ${index + 1}`}
                    onClick={() => {
                      if (row.saved) draft.removedLanguages.push(row.saved);
                      draft.languages.splice(index, 1);
                      changed();
                    }}
                  >
                    <Trash2 size={18} />
                  </Button>
                )}
              </div>
              <div className="form-grid">
                <Select
                  required
                  searchable
                  label={t("spokenLanguage")}
                  error={
                    errors[`${row.key}.language`]
                      ? t(errors[`${row.key}.language`])
                      : undefined
                  }
                  value={row.language}
                  onValueChange={(value) => {
                    row.language = value;
                    changed(`${row.key}.language`);
                  }}
                >
                  <option value="">{t("select")}</option>
                  {draft.languageOptions
                    .filter(
                      (item) =>
                        item.id === row.language ||
                        !draft.languages.some(
                          (other, otherIndex) =>
                            otherIndex !== index && other.language === item.id,
                        ),
                    )
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {name(item)}
                      </option>
                    ))}
                </Select>
                <Select
                  required
                  label={t("proficiency")}
                  error={
                    errors[`${row.key}.proficiency`]
                      ? t(errors[`${row.key}.proficiency`])
                      : undefined
                  }
                  value={row.proficiency}
                  onValueChange={(value) => {
                    row.proficiency = value as typeof row.proficiency;
                    changed(`${row.key}.proficiency`);
                  }}
                >
                  <option value="">{t("select")}</option>
                  {(
                    [
                      "basic",
                      "intermediate",
                      "advanced",
                      "fluent_native",
                    ] as const
                  ).map((value) => (
                    <option key={value} value={value}>
                      {t(value === "fluent_native" ? "fluent" : value)}
                    </option>
                  ))}
                </Select>
              </div>
            </Card>
          ))}
          <Button
            variant="secondary"
            className="add-language-btn"
            disabled={
              draft.languageOptions.length > 0 &&
              draft.languages.length >= draft.languageOptions.length
            }
            onClick={() => {
              draft.languages.push({
                key: crypto.randomUUID(),
                language: "",
                proficiency: "",
              });
              changed();
            }}
          >
            <Plus size={17} />
            {t(draft.languages.length ? "add" : "addLanguage")}
          </Button>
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
        count={draft.educations.length}
      >
        {draft.educations.map((row, index) => (
          <Card key={row.key}>
            <div className="section-title">
              <h2>
                {row.level
                  ? name(draft.levels.find((item) => item.id === row.level))
                  : t("qualificationDetails")}
              </h2>
              <Button
                variant="ghost"
                aria-label={`${t("remove")} ${index + 1}`}
                onClick={() => {
                  if (row.saved) draft.removedEducation.push(row.saved);
                  draft.educations.splice(index, 1);
                  changed();
                }}
              >
                <Trash2 size={18} />
              </Button>
            </div>
            <Select
              required
              label={t("educationLevel")}
              error={
                errors[`${row.key}.level`]
                  ? t(errors[`${row.key}.level`])
                  : undefined
              }
              value={row.level}
              onValueChange={(value) => {
                row.level = value;
                changed(`${row.key}.level`);
              }}
            >
              <option value="">{t("select")}</option>
              {draft.levels.map((item) => (
                <option key={item.id} value={item.id}>
                  {name(item)}
                </option>
              ))}
            </Select>
          </Card>
        ))}
        {draft.educations.length === 0 && (
          <Button
            variant="secondary"
            onClick={() => {
              draft.educations.push({ key: crypto.randomUUID(), level: "" });
              changed();
            }}
          >
            <Plus size={17} />
            {t("addEducation")}
          </Button>
        )}
      </OptionalSection>
      <OptionalSection
        id="credentials"
        title={t("credentials")}
        body={t("credentialsCompactBody")}
        count={draft.credentials.length}
      >
        {draft.credentials.map((row, index) => {
          const type = draft.types.find((item) => item.id === row.type);
          return (
            <Card key={row.key}>
              <div className="section-title">
                <h2>{name(type)}</h2>
                <Button
                  variant="ghost"
                  aria-label={`${t("remove")} ${index + 1}`}
                  onClick={() => {
                    if (row.saved) draft.removedDocuments.push(row.saved);
                    draft.credentials.splice(index, 1);
                    changed();
                  }}
                >
                  <Trash2 size={18} />
                </Button>
              </div>
              <Select
                required
                label={t("documentType")}
                error={
                  errors[`${row.key}.type`]
                    ? t(errors[`${row.key}.type`])
                    : undefined
                }
                value={row.type}
                onValueChange={(value) => {
                  row.type = value;
                  changed(`${row.key}.type`);
                }}
              >
                {draft.types.map((item) => (
                  <option key={item.id} value={item.id}>
                    {name(item)}
                  </option>
                ))}
              </Select>
              <FileUpload
                required
                label={t("credentials")}
                errorMessage={
                  errors[`${row.key}.file`]
                    ? t(errors[`${row.key}.file`])
                    : undefined
                }
                help={`${row.file ? t("fileSaveHint") : row.saved ? t("savedFile") : ""} ${documentFileHint(type)}`.trim()}
                file={row.file}
                saved={
                  !row.file && row.saved
                    ? {
                        name: row.saved.original_filename,
                        size: row.saved.size_bytes,
                      }
                    : undefined
                }
                accept={type?.allowed_mime_types.join(",")}
                validate={(file) =>
                  type && validReportFile(file, type)
                    ? undefined
                    : t("reportFileInvalid")
                }
                onChange={(file) => {
                  row.file = file;
                  if (!file && row.saved) {
                    draft.removedDocuments.push(row.saved);
                    row.saved = undefined;
                  }
                  changed(`${row.key}.file`);
                }}
              />
            </Card>
          );
        })}
        <Button
          variant="secondary"
          disabled={!draft.types.length}
          onClick={() => {
            draft.credentials.push({
              key: crypto.randomUUID(),
              type: draft.types[0].id,
            });
            changed();
          }}
        >
          <Plus size={17} />
          {t(draft.credentials.length ? "add" : "addCredential")}
        </Button>
      </OptionalSection>
    </>
  );
}

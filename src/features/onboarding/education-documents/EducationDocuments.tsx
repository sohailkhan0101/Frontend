import { Plus, Trash2 } from "lucide-react";
import { Button, Card, Select } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import type { SkillsDraft } from "../work-role/skills-draft";
import { educationLevels } from "../work-role/skills-draft";
import { FileUpload } from "../../../components/forms/FileUpload";
import type { MessageKey } from "../../../i18n/messages";
export function EducationDocuments({
  documents = false,
  draft: p,
}: {
  documents?: boolean;
  draft: SkillsDraft;
}) {
  const { t } = usePreferences();
  function add() {
    if (documents)
      p.setCredentials([
        ...p.credentials,
        {
          id: crypto.randomUUID(),
          type: "certification",
        },
      ]);
    else
      p.setEducations([
        ...p.educations,
        { id: crypto.randomUUID(), level: "" },
      ]);
  }
  return (
    <>
      {documents ? (
        <>
          {!p.credentials.length && (
            <Button variant="secondary" onClick={add}>
              <Plus size={17} />
              {t("addCredential")}
            </Button>
          )}
          {p.credentials.map((entry, index) => (
            <Card key={entry.id}>
              <div className="section-title">
                <h2>{t(entry.type as MessageKey)}</h2>
                <Button
                  variant="ghost"
                  aria-label={`${t("remove")} ${index + 1}`}
                  onClick={() => {
                    p.setCredentials(
                      p.credentials.filter((x) => x.id !== entry.id),
                    );
                    p.setFile(entry.id, undefined);
                  }}
                >
                  <Trash2 size={18} />
                </Button>
              </div>
              <Select
                label={t("documentType")}
                value={entry.type}
                onValueChange={(value) =>
                  p.setCredentials(
                    p.credentials.map((x) =>
                      x.id === entry.id ? { ...x, type: value } : x,
                    ),
                  )
                }
              >
                {(["certification", "accreditation"] as const).map((key) => (
                  <option key={key} value={key}>
                    {t(key)}
                  </option>
                ))}
              </Select>
              <FileUpload
                label={t("credentials")}
                file={p.files[entry.id]}
                onChange={(file) => p.setFile(entry.id, file)}
              />
            </Card>
          ))}
        </>
      ) : (
        <>
          {!p.educations.length && (
            <Button variant="secondary" onClick={add}>
              <Plus size={17} />
              {t("addEducation")}
            </Button>
          )}
          {p.educations.map((entry, index) => (
            <Card key={entry.id}>
              <div className="section-title">
                <h2>
                  {entry.level ? t(entry.level) : t("qualificationDetails")}
                </h2>
                <Button
                  variant="ghost"
                  aria-label={`${t("remove")} ${index + 1}`}
                  onClick={() =>
                    p.setEducations(
                      p.educations.filter((x) => x.id !== entry.id),
                    )
                  }
                >
                  <Trash2 size={18} />
                </Button>
              </div>
              <Select
                label={t("educationLevel")}
                value={entry.level}
                onValueChange={(value) =>
                  p.setEducations(
                    p.educations.map((x) =>
                      x.id === entry.id
                        ? { ...x, level: value as MessageKey }
                        : x,
                    ),
                  )
                }
              >
                <option value="">{t("select")}</option>
                {educationLevels.map((key) => (
                  <option value={key} key={key}>
                    {t(key)}
                  </option>
                ))}
              </Select>
            </Card>
          ))}
        </>
      )}
      {documents && p.credentials.length > 0 && (
        <Button variant="secondary" onClick={add}>
          <Plus size={17} />
          {t("add")}
        </Button>
      )}
    </>
  );
}

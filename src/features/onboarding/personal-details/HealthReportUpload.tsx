import { DateField } from "../../../components/forms/DateField";
import { FileUpload } from "../../../components/forms/FileUpload";
import { Alert } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import { formatFileSize } from "../../../utils/file-validation";
import type { DocumentType, WorkerDocument } from "../../../types/worker";
import type { ReportDraft, ReportKind } from "./about-you.service";

export function validReportFile(file: File, type: DocumentType) {
  const extensions: Record<string, string[]> = {
    "application/pdf": ["pdf"],
    "image/jpeg": ["jpg", "jpeg"],
    "image/png": ["png"],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
      "docx",
    ],
  };
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  return (
    file.size > 0 &&
    file.size <= type.max_size_bytes &&
    type.allowed_mime_types.some(
      (mime) =>
        extensions[mime]?.includes(ext) &&
        (!file.type ||
          file.type === "application/octet-stream" ||
          file.type === mime),
    )
  );
}
export function HealthReportUpload({
  kind,
  type,
  documents,
  draft,
  onChange,
  error,
}: {
  kind: ReportKind;
  type?: DocumentType;
  documents: WorkerDocument[];
  draft: ReportDraft;
  onChange: (draft: ReportDraft) => void;
  error?: string;
}) {
  const { t } = usePreferences();
  if (!type) return <Alert tone="error">{t("reportTypeUnavailable")}</Alert>;
  const choices = documents.filter(
    (doc) =>
      doc.document_type_id === type.id &&
      ["uploaded", "pending_review", "accepted"].includes(doc.document_status),
  );
  const saved = choices.find((doc) => doc.id === draft.documentId);
  const help = `${type.allowed_mime_types.map((mime) => (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ? "DOCX" : mime.split("/")[1].toUpperCase())).join(", ")} · ${formatFileSize(type.max_size_bytes)}`;
  return (
    <div className="form-stack">
      <FileUpload
        label={t(kind === "disability" ? "disabilityReport" : "chronicReport")}
        required
        file={draft.file}
        saved={saved}
        accept={type.allowed_mime_types.join(",")}
        help={help}
        errorMessage={error}
        validate={(file) =>
          validReportFile(file, type) ? undefined : t("reportFileInvalid")
        }
        onChange={(file) => onChange({ ...draft, file, documentId: "" })}
      />
      {type.requires_expiry && draft.file && (
        <DateField
          label={t("expiryDate")}
          required
          min={new Date().toISOString().slice(0, 10)}
          value={draft.expiresOn}
          onChange={(value) => onChange({ ...draft, expiresOn: value })}
        />
      )}
      {draft.file && <p className="field-hint">{t("reportWillUpload")}</p>}
    </div>
  );
}

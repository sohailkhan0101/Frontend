import { useEffect, useState } from "react";
import { documentsApi } from "../../../api/documents.api";
import { apiError, type ApiError } from "../../../api/client";
import { RegistrationError } from "../../auth/RegistrationError";
import { matchReportType } from "./about-you.service";
import { DateField } from "../../../components/forms/DateField";
import { FileUpload } from "../../../components/forms/FileUpload";
import { Alert, Button } from "../../../components/ui/primitives";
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
function ReportTypeLookup({
  kind,
  onFound,
}: {
  kind: ReportKind;
  onFound: (type: DocumentType) => void;
}) {
  const { t } = usePreferences();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void documentsApi
      .searchTypes(kind, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        const type = matchReportType(result.document_types, kind);
        setLoading(false);
        if (type) onFound(type);
      })
      .catch((problem) => {
        if (!controller.signal.aborted) {
          setError(apiError(problem));
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [attempt, kind, onFound]);
  if (loading) return <p role="status">{t("loadingReportType")}</p>;
  return (
    <div className="form-stack">
      {error ? (
        <RegistrationError error={error} reveal={false} />
      ) : (
        <Alert tone="error">{t("workerReportTypeMissing")}</Alert>
      )}
      <Button
        type="button"
        variant="secondary"
        onClick={() => setAttempt((count) => count + 1)}
      >
        {t("retry")}
      </Button>
    </div>
  );
}

export function HealthReportUpload({
  kind,
  type,
  documents,
  draft,
  onChange,
  onTypeFound,
  error,
}: {
  kind: ReportKind;
  type?: DocumentType;
  documents: WorkerDocument[];
  draft: ReportDraft;
  onTypeFound: (type: DocumentType) => void;
  onChange: (draft: ReportDraft) => void;
  error?: string;
}) {
  const { t } = usePreferences();
  if (!type) return <ReportTypeLookup kind={kind} onFound={onTypeFound} />;
  const choices = documents.filter(
    (doc) =>
      doc.document_type_id === type.id &&
      ["uploaded", "pending_review", "accepted"].includes(doc.file_status),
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

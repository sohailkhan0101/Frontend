import { DocumentPreview } from "./DocumentPreview";
import type { WorkerDocument } from "../../types/worker";
import { useId, useRef, useState } from "react";
import { CheckCircle2, FileText, UploadCloud, X } from "lucide-react";
import { usePreferences } from "../../stores/preferences";
import {
  isPreviewFileAllowed,
  formatFileSize,
} from "../../utils/file-validation";
import { Button } from "../ui/primitives";
export function FileUpload({
  label,
  file,
  onChange,
  forcedError = false,
  sample,
  required = false,
  saved,
  accept = ".pdf,.docx,.jpg,.jpeg,.png",
  validate,
  help,
  errorMessage,
}: {
  label: string;
  required?: boolean;
  saved?: WorkerDocument;
  accept?: string;
  validate?: (file: File) => string | undefined;
  help?: string;
  errorMessage?: string;
  file?: File;
  onChange: (file: File | undefined) => void;
  forcedError?: boolean;
  sample?: { name: string; size: number };
}) {
  const { t } = usePreferences();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const [validationError, setValidationError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const invalid = !!(error || forcedError || validationError || errorMessage);
  function select(file?: File) {
    if (!file) return;
    const problem = validate?.(file);
    setValidationError(problem);
    if (problem) return;
    if (!validate && !isPreviewFileAllowed(file)) {
      setError(true);
      return;
    }
    setError(false);
    onChange(file);
  }
  return (
    <div className={`field upload-field ${invalid ? "upload-invalid" : ""}`}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="required-mark" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      <input
        ref={input}
        id={id}
        className="sr-only"
        type="file"
        aria-required={required || undefined}
        aria-invalid={invalid}
        accept={accept}
        aria-describedby={`${id}-help`}
        onChange={(e) => {
          select(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {file || sample || saved ? (
        <>
          <div className="selected-file">
            <FileText size={25} />
            <div>
              <strong dir="auto">
                {file?.name || saved?.original_filename || sample?.name}
              </strong>
              <small>
                {formatFileSize(
                  file?.size ?? saved?.size_bytes ?? sample?.size ?? 0,
                )}{" "}
                · {saved && !file ? t("savedFile") : t("fileSelected")}
              </small>
            </div>
            {!invalid && <CheckCircle2 size={18} className="success-icon" />}
            <Button variant="ghost" onClick={() => input.current?.click()}>
              {t("replace")}
            </Button>
            <Button
              variant="ghost"
              aria-label={`${t("remove")} ${label}`}
              onClick={() => {
                onChange(undefined);
                setError(false);
                setValidationError(undefined);
              }}
            >
              <X size={18} />
            </Button>
          </div>
          {(file || saved) && (
            <DocumentPreview
              name={file?.name ?? saved?.original_filename ?? ""}
              file={file}
              saved={file ? undefined : saved}
            />
          )}
        </>
      ) : (
        <button
          type="button"
          className={`upload-zone ${dragging ? "dragging" : ""}`}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            select(e.dataTransfer.files[0]);
          }}
        >
          <span className="upload-icon">
            <UploadCloud size={23} />
          </span>
          <span className="upload-copy">
            <strong>{t("upload")}</strong>
            <span>{t("drop")}</span>
          </span>
          <small>{help || t("uploadHint")}</small>
        </button>
      )}
      <p
        id={`${id}-help`}
        className={
          error || forcedError || validationError || errorMessage
            ? "field-error"
            : "field-hint"
        }
        role={
          error || forcedError || validationError || errorMessage
            ? "alert"
            : undefined
        }
      >
        {validationError ||
          errorMessage ||
          (error
            ? t("fileError")
            : forcedError
              ? t("uploadError")
              : help || (saved && !file ? t("savedFile") : t("localOnly")))}
      </p>
    </div>
  );
}

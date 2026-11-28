import { DocumentPreview } from "../../components/forms/DocumentPreview";
import type { MessageKey } from "../../i18n/messages";
import type { WorkerDocument } from "../../types/worker";
import { usePreferences } from "../../stores/preferences";

export function DocumentPreviewRow({
  label,
  fileName,
  blob,
  saved,
  onError,
}: {
  label: MessageKey;
  fileName: string;
  blob?: Blob;
  saved?: WorkerDocument;
  onError?: (error: unknown) => void;
}) {
  const { t } = usePreferences();
  return (
    <div className="review-row document-row">
      <dt>{t(label)}</dt>
      <dd>
        <DocumentPreview
          showName
          name={fileName}
          file={blob}
          saved={saved}
          onError={onError}
        />
      </dd>
    </div>
  );
}

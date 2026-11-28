import { useEffect, useId, useRef, useState } from "react";
import {
  Download,
  Eye,
  EyeOff,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { documentsApi } from "../../api/documents.api";
import { downloadFilename } from "../../utils/document-display";
import { usePreferences } from "../../stores/preferences";
import { Dialog, Button } from "../ui/primitives";
import type { WorkerDocument } from "../../types/worker";

type Source = {
  name: string;
  file?: Blob;
  saved?: WorkerDocument;
  onError?: (error: unknown) => void;
};
type Content = {
  url: string;
  name: string;
  kind: "image" | "pdf" | "text" | "other";
  text?: string;
};

async function readContent(
  blob: Blob,
  name: string,
  mime: string,
): Promise<Omit<Content, "url"> & { blob: Blob }> {
  if (/\.pdf$/i.test(name) || mime === "application/pdf") {
    if (!(await blob.slice(0, 5).text()).startsWith("%PDF-"))
      throw new Error("Invalid PDF");
    return {
      blob: blob.slice(0, blob.size, "application/pdf"),
      name,
      kind: "pdf",
    };
  }
  if (
    /\.(png|jpe?g|gif|webp)$/i.test(name) ||
    /^image\/(png|jpeg|gif|webp)$/.test(mime)
  ) {
    return { blob, name, kind: "image" };
  }
  if (/\.docx$/i.test(name) || mime.endsWith("wordprocessingml.document")) {
    const { unzipSync, strFromU8 } = await import("fflate");
    const xml = unzipSync(new Uint8Array(await blob.arrayBuffer()), {
      filter: (entry) =>
        entry.name === "word/document.xml" &&
        entry.originalSize <= 8 * 1024 * 1024,
    })["word/document.xml"];
    if (xml) {
      const doc = new DOMParser().parseFromString(
        strFromU8(xml),
        "application/xml",
      );
      const paragraphs = Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
        Array.from(
          p.getElementsByTagNameNS("*", "t"),
          (node) => node.textContent,
        ).join(""),
      );
      if (paragraphs.some((p) => p.trim()))
        return { blob, name, kind: "text", text: paragraphs.join("\n\n") };
    }
  }
  return { blob, name, kind: "other" };
}

function PreviewPanel({
  file,
  saved,
  name,
  id,
  onError,
}: Source & { id: string }) {
  const { t } = usePreferences();
  const [data, setData] = useState<Content>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [modal, setModal] = useState(false);
  const [zoom, setZoom] = useState(1);
  const reportError = useRef(onError);
  reportError.current = onError;
  const savedId = saved?.id,
    version = saved?.row_version,
    mime = saved?.mime_type;
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    setData(undefined);
    setError(false);
    setZoom(1);
    async function load() {
      if (!active) return;
      const response =
        !file && savedId ? await documentsApi.download(savedId) : undefined;
      const blob = file ?? response?.blob;
      if (!blob || !active) return;
      const result = await readContent(
        blob,
        downloadFilename(response?.disposition, name),
        mime || blob.type,
      );
      if (!active) return;
      url = URL.createObjectURL(result.blob);
      setData({ url, name: result.name, kind: result.kind, text: result.text });
    }
    void Promise.resolve()
      .then(load)
      .catch((error) => {
        if (active) {
          setError(true);
          reportError.current?.(error);
        }
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, savedId, version, mime, name, attempt]);

  function content() {
    if (!data) return null;
    switch (data.kind) {
      case "pdf":
        return <iframe className="preview-pdf" title={name} src={data.url} />;
      case "image":
        return (
          <div className="preview-image">
            <img
              src={data.url}
              onError={() => setError(true)}
              alt={name}
              style={{ width: `${zoom * 100}%` }}
            />
          </div>
        );
      case "text":
        return (
          <div dir="auto" className="preview-word">
            {data.text}
          </div>
        );
      default:
        return <p>{t("unsupportedPreview")}</p>;
    }
  }
  const tools = data && (
    <>
      {data.kind === "image" && (
        <>
          <button
            type="button"
            className="review-doc-action-btn"
            aria-label={t("zoomOut")}
            disabled={zoom <= 0.5}
            onClick={() => setZoom(zoom - 0.25)}
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            className="review-doc-action-btn"
            aria-label={t("zoomIn")}
            disabled={zoom >= 2.5}
            onClick={() => setZoom(zoom + 0.25)}
          >
            <ZoomIn size={15} />
          </button>
        </>
      )}
      <a
        href={data.url}
        download={data.name}
        className="review-doc-action-btn"
        aria-label={t("downloadDocument")}
        title={t("downloadDocument")}
      >
        <Download size={16} />
      </a>
    </>
  );
  return (
    <section
      id={id}
      className="review-doc-inline-preview"
      aria-label={t("previewDocument")}
    >
      <div className="review-doc-header">
        <strong className="review-doc-header-title" dir="auto">
          {name}
        </strong>
        <div className="review-doc-actions">
          {tools}
          {data && (
            <button
              type="button"
              className="review-doc-action-btn"
              onClick={() => setModal(true)}
              aria-label={t("fullscreenPreview")}
              title={t("fullscreenPreview")}
            >
              <Maximize2 size={16} />
            </button>
          )}
        </div>
      </div>
      {error ? (
        <div role="alert">
          {t("documentPreviewError")}{" "}
          <Button variant="ghost" onClick={() => retry(attempt + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : data ? (
        content()
      ) : (
        <p role="status">{t("loadingDocument")}</p>
      )}
      {modal && (
        <Dialog open onClose={() => setModal(false)} title={name}>
          <div className="review-doc-actions">{tools}</div>
          {content()}
        </Dialog>
      )}
    </section>
  );
}

export function DocumentPreview({
  name,
  file,
  saved,
  onError,
  showName = false,
}: Source & { showName?: boolean }) {
  const { t } = usePreferences();
  const id = useId();
  const [open, setOpen] = useState(false);
  if (!file && !saved) return showName ? <bdi>{name}</bdi> : null;
  return (
    <div className="file-preview">
      <button
        className="review-doc-trigger"
        type="button"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <EyeOff size={15} /> : <Eye size={15} />}
        <span dir="auto">
          {showName ? name : t(open ? "hidePreview" : "previewDocument")}
        </span>
        {showName && (
          <span className="sr-only">
            {t(open ? "hidePreview" : "previewDocument")}
          </span>
        )}
      </button>
      {open && (
        <PreviewPanel
          id={id}
          name={name}
          file={file}
          saved={saved}
          onError={onError}
        />
      )}
    </div>
  );
}

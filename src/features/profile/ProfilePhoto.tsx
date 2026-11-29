import { useEffect, useRef, useState } from "react";
import { Camera, UserRound } from "lucide-react";
import { Button, Dialog } from "../../components/ui/primitives";
import { usePreferences } from "../../stores/preferences";
import type { MessageKey } from "../../i18n/messages";

export type ProfilePhoto = { value: string; save: (value: string) => void };

// Sample photo lives only in this tab, independently of authenticated accounts.
export const previewPhoto = { value: "" };

export function Portrait({ value }: { value: string }) {
  return (
    <span className="candidate-portrait">
      {value ? <img alt="" src={value} /> : <UserRound aria-hidden="true" />}
    </span>
  );
}

async function thumbnail(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const edge = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(edge, 384);
    const ctx = canvas.getContext("2d");
    if (!ctx || !edge) throw new Error("Invalid image");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      image,
      (image.naturalWidth - edge) / 2,
      (image.naturalHeight - edge) / 2,
      edge,
      edge,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoDialog({
  photo,
  finish,
  optional = false,
}: {
  photo: ProfilePhoto;
  finish: () => void;
  optional?: boolean;
}) {
  const { t } = usePreferences();
  const [value, setValue] = useState(photo.value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  return (
    <Dialog open title={t("profilePhoto")} onClose={finish}>
      <div className="candidate-photo-editor">
        <Portrait value={value} />
        <p>{t("photoHelp")}</p>
        <label className="button button-secondary photo-file">
          <Camera size={16} /> {t("choosePhoto")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              const token = ++revision.current;
              setBusy(false);
              if (
                !["image/jpeg", "image/png", "image/webp"].includes(
                  file.type,
                ) ||
                file.size > 5 * 1024 * 1024
              ) {
                setError("photoInvalid");
                return;
              }
              setError(undefined);
              setBusy(true);
              try {
                const result = await thumbnail(file);
                if (token === revision.current) setValue(result);
              } catch {
                if (token === revision.current) setError("photoInvalid");
              } finally {
                if (token === revision.current) setBusy(false);
              }
            }}
          />
        </label>
        {error && (
          <span role="alert" className="field-error">
            {t(error)}
          </span>
        )}
      </div>
      <div className="dialog-actions">
        <Button variant="ghost" onClick={finish}>
          {t(optional ? "skip" : "cancel")}
        </Button>
        <Button
          disabled={
            busy || !value || value === photo.value || error === "photoInvalid"
          }
          onClick={() => {
            try {
              photo.save(value);
              finish();
            } catch {
              setError("photoSaveError");
            }
          }}
        >
          {t("savePhoto")}
        </Button>
      </div>
    </Dialog>
  );
}

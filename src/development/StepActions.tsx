import { ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import { usePreferences } from "../stores/preferences";
import { Button } from "../components/ui/primitives";
import { usePreviewNavigation } from "./usePreviewNavigation";
import { usePreview } from "./PreviewContext";
import type { ScreenId } from "./screens";
import type { MessageKey } from "../i18n/messages";
export function StepActions({
  optional = false,
  to,
  label = "next",
  onNext,
  disabled = false,
}: {
  optional?: boolean;
  to?: ScreenId;
  label?: MessageKey;
  onNext?: () => void;
  disabled?: boolean;
}) {
  const { t } = usePreferences();
  const nav = usePreviewNavigation();
  const p = usePreview();
  function forward() {
    p.notify("demoSaved");
    if (p.values.returnToReview === "yes" && to!=="questionnaire") {
      p.set("returnToReview", "");
      nav.go("review");
    } else if (onNext) onNext();
    else if (to) nav.go(to);
    else nav.next();
  }
  return (
    <>
      <div className="step-actions">
        <Button variant="ghost" onClick={nav.back}>
          <ArrowLeft className="directional" size={17} />
          {t("back")}
        </Button>
        <div>
          {optional && (
            <Button variant="ghost" onClick={forward} disabled={disabled}>
              {t("skip")}
            </Button>
          )}
          <Button onClick={forward} disabled={disabled}>
            {t(p.values.returnToReview === "yes" ? "saveReview" : label)}
            <ArrowRight className="directional" size={17} />
          </Button>
        </div>
      </div>
      <p className="session-note">
        <LockKeyhole size={13} />
        {t("sessionOnly")}
      </p>
    </>
  );
}

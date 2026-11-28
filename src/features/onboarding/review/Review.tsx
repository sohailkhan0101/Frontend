import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { PageHeading } from "../../../components/common/PageHeading";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Dialog,
} from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import { usePreview } from "../../../development/PreviewContext";
import { usePreviewNavigation } from "../../../development/usePreviewNavigation";
import { ProfileDetails } from "../../profile/ProfileDetails";
import type { MessageKey } from "../../../i18n/messages";

const REVIEW_CONSENT_KEYS = [
  "accuracy",
  "termsAndPrivacyAgree",
  "consent",
] as const;

export function Review() {
  const { t } = usePreferences();
  const p = usePreview();
  const nav = usePreviewNavigation();
  const [confirm, setConfirm] = useState(false);
  const [legal, setLegal] = useState<MessageKey | null>(null);

  const allSelected = REVIEW_CONSENT_KEYS.every(
    (key) => p.values[key] === "yes",
  );
  const someSelected = REVIEW_CONSENT_KEYS.some(
    (key) => p.values[key] === "yes",
  );

  function handleSelectAll(checked: boolean) {
    for (const key of REVIEW_CONSENT_KEYS) {
      p.set(key, checked ? "yes" : "no");
    }
  }

  return (
    <div className="registration-review">
      <PageHeading title={t("reviewTitle")} body={t("reviewBody")} />
      <ProfileDetails
        onEdit={(screen, section) => {
          p.set("returnToReview", "yes");
          nav.go(screen, section);
        }}
      />
      <Card className="consent-card registration-checklist">
        <div className="section-title">
          <ShieldCheck size={21} />
          <h2>{t("submissionChecklist")}</h2>
        </div>
        <div className="consent-select-all">
          <Checkbox
            label={t("selectAll")}
            checked={allSelected}
            indeterminate={someSelected && !allSelected}
            onChange={(event) => handleSelectAll(event.target.checked)}
          />
        </div>
        {REVIEW_CONSENT_KEYS.map((key) => (
          <Checkbox
            key={key}
            label={t(key)}
            checked={p.values[key] === "yes"}
            onChange={(event) =>
              p.set(key, event.target.checked ? "yes" : "no")
            }
          />
        ))}
        <div className="legal-links">
          <button className="text-link" onClick={() => setLegal("terms")}>
            {t("terms")}
          </button>
          <button className="text-link" onClick={() => setLegal("privacy")}>
            {t("privacy")}
          </button>
        </div>
        <p className="field-hint">{t("legalPending")}</p>
        <div className="step-actions">
          <Button variant="ghost" onClick={nav.back}>
            <ArrowLeft size={17} className="directional" />
            {t("back")}
          </Button>
          <Button disabled={!allSelected} onClick={() => setConfirm(true)}>
            {t("submit")}
            <ArrowRight size={17} className="directional" />
          </Button>
        </div>
      </Card>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t("submitTitle")}
      >
        <div className="dialog-illustration">
          <FileText size={32} />
          <Check size={18} />
        </div>
        <p>{t("submitBody")}</p>
        <Alert>{t("confirmationNote")}</Alert>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            {t("cancel")}
          </Button>
          <Button
            onClick={() => {
              setConfirm(false);
              p.set("returnToReview", "");
              p.set("status", "submitted");
              nav.go("confirmation");
            }}
          >
            {t("submitPreview")}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={!!legal}
        onClose={() => setLegal(null)}
        title={legal ? t(legal) : ""}
      >
        <p>{t("legalPending")}</p>
      </Dialog>
    </div>
  );
}

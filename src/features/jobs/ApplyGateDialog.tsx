import { useNavigate } from "react-router-dom";
import { Lock, Sparkles, MapPin, Calendar } from "lucide-react";
import type { Job } from "../../types/jobs";
import { usePreferences } from "../../stores/preferences";
import { useSession } from "../../stores/session";
import { Button, Dialog } from "../../components/ui/primitives";
import { ProviderButtons } from "../auth/OAuth";
import { PENDING_NEXT_STORAGE_KEY } from "../../lib/safeNext";

export interface ApplyGateDialogProps {
  open: boolean;
  signedInPreview?: boolean;
  onClose: () => void;
  job: Job | null;
  variant?: "apply" | "save";
}

export function ApplyGateDialog({
  open,
  onClose,
  job,
  variant = "apply",
  signedInPreview,
}: ApplyGateDialogProps) {
  const { t, locale } = usePreferences();
  const session = useSession();
  const navigate = useNavigate();

  if (!job) return null;

  const jobPath = `/jobs/${job.id}`;
  const nextParam = `?next=${encodeURIComponent(jobPath)}`;

  const setPendingNextStorage = () => {
    try {
      sessionStorage.setItem(PENDING_NEXT_STORAGE_KEY, jobPath);
    } catch {
      /* ignore */
    }
  };

  const handleCreateAccount = () => {
    setPendingNextStorage();
    onClose();
    navigate(`/register${nextParam}`);
  };

  const handleSignIn = () => {
    setPendingNextStorage();
    onClose();
    navigate(`/login${nextParam}`);
  };

  const handleFinishProfile = () => {
    if (signedInPreview) {
      onClose();
      navigate("/preview/personal");
      return;
    }
    setPendingNextStorage();
    onClose();
    navigate(`/start${nextParam}`);
  };

  const primaryTitle = locale === "ar" ? job.titleAr : job.titleEn;
  const eventName = locale === "ar" ? job.event.nameAr : job.event.nameEn;
  const cityName = locale === "ar" ? job.cityAr : job.cityEn;
  const durationText = locale === "ar" ? job.durationAr : job.durationEn;

  const dialogTitle = t(variant === "save" ? "gateSaveTitle" : "gateApplyTitle");

  return (
    <Dialog open={open} onClose={onClose} title={dialogTitle}>
      <div className="apply-gate-body">
        {/* Job summary card snippet */}
        <div className="apply-gate-job-snippet">
          <div className="apply-gate-job-title" lang={locale === "ar" ? "ar" : "en"}>
            {primaryTitle}
          </div>
          <div className="apply-gate-job-meta" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Sparkles size={13} className="directional" />
              <span>{eventName}</span>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <MapPin size={13} />
              <span>{cityName}</span>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Calendar size={13} />
              <span>{durationText}</span>
            </span>
          </div>
        </div>

        <p className="apply-gate-promise">
            <Lock size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 6, color: "var(--primary)" }} />
            {t("gateReturnPromise")}
          </p>

        {/* If user has an access session with incomplete profile */}
        {(signedInPreview ?? (session.kind === "access")) ? (
          <div className="apply-gate-actions">
            <Button variant="primary" onClick={handleFinishProfile}>
              {t("gateFinishProfile")}
            </Button>
          </div>
        ) : (
          <div className="apply-gate-actions">
            {/* Primary Action: Create account */}
            <Button variant="primary" onClick={handleCreateAccount}>
              {t("createAccount")}
            </Button>

            <ProviderButtons beforeStart={setPendingNextStorage} />
            {/* Secondary Action: Sign in */}
            <div style={{ textAlign: "center", marginTop: 8 }}>
              <span style={{ fontSize: 13, color: "var(--muted)", marginInlineEnd: 6 }}>
                {t("alreadyHaveAccount")}
              </span>
              <button
                type="button"
                className="text-link"
                style={{ fontWeight: 600 }}
                onClick={handleSignIn}
              >
                {t("signInToYourAccount")}
              </button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

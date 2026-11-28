import { useNavigate } from "react-router-dom";
import { Lock, Sparkles, MapPin, Calendar } from "lucide-react";
import type { Job } from "../../types/jobs";
import { usePreferences } from "../../stores/preferences";
import { useSession } from "../../stores/session";
import { Button, Dialog } from "../../components/ui/primitives";
import { guestPreview } from "../../app/guestPreview";
import { PENDING_NEXT_STORAGE_KEY } from "../../lib/safeNext";

export interface ApplyGateDialogProps {
  open: boolean;
  onClose: () => void;
  job: Job | null;
  variant?: "apply" | "save";
}

export function ApplyGateDialog({
  open,
  onClose,
  job,
  variant = "apply",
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
    setPendingNextStorage();
    onClose();
    navigate(`/start${nextParam}`);
  };

  const primaryTitle = locale === "ar" ? job.titleAr : job.titleEn;
  const eventName = locale === "ar" ? job.event.nameAr : job.event.nameEn;
  const cityName = locale === "ar" ? job.cityAr : job.cityEn;
  const durationText = locale === "ar" ? job.durationAr : job.durationEn;

  const dialogTitle = guestPreview
    ? t("guestPreviewTitle")
    : t(variant === "save" ? "gateSaveTitle" : "gateApplyTitle");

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

        {guestPreview ? (
          <p className="apply-gate-promise">{t("guestPreviewBody")}</p>
        ) : (
          <p className="apply-gate-promise">
            <Lock size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 6, color: "var(--primary)" }} />
            {t("gateReturnPromise")}
          </p>
        )}

        {/* If user has an access session with incomplete profile */}
        {guestPreview ? (
          <div className="apply-gate-actions">
            <Button
              onClick={() => {
                onClose();
                navigate("/preview/personal");
              }}
            >
              {t("exploreOnboarding")}
            </Button>
          </div>
        ) : session.kind === "access" ? (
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

            {/* Social Logins: Disabled with explicit disclaimer */}
            <div className="social-login-block" style={{ marginTop: 4 }}>
              <button
                type="button"
                className="social-btn"
                disabled
                aria-disabled="true"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.761H12.545z"
                  />
                </svg>
                <span>Google</span>
              </button>

              <button
                type="button"
                className="social-btn"
                disabled
                aria-disabled="true"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.84c.62-.75 1.04-1.8 0.92-2.84-.9.04-1.98.6-2.62 1.35-.57.65-1.06 1.71-.93 2.72 1.01.08 2.02-.48 2.63-1.23z"
                  />
                </svg>
                <span>Apple</span>
              </button>

              <p className="social-disabled-hint">
                {t("gateGoogleAppleNotice")}
              </p>
            </div>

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

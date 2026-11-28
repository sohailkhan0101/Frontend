import { Link, useLocation } from "react-router-dom";
import { guestPreview } from "../app/guestPreview";
import { ProfileNavigation } from "./ProfileNavigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Globe2, HelpCircle, X } from "lucide-react";
import { usePreferences } from "../stores/preferences";
import { usePreview } from "../development/PreviewContext";
import { usePreviewNavigation } from "../development/usePreviewNavigation";
import { groups } from "../development/screens";
import { PreviewToolbar } from "../development/PreviewToolbar";
import { Button, Dialog } from "../components/ui/primitives";
import { LanguageSilkStrands } from "../features/auth/LanguageSilkStrands";
import { RegistrationStepper } from "../components/common/RegistrationStepper";

export function OnboardingShell({
  children,
  auth = false,
}: {
  children: ReactNode;
  auth?: boolean;
}) {
  const { t, locale, setLocale } = usePreferences();
  const nav = usePreviewNavigation();
  const p = usePreview();
  const [help, setHelp] = useState(false);
  const group = nav.current.group;
  const completedJourney = nav.current.id === "confirmation";
  const location = useLocation();
  const scrollPanel = useRef<HTMLDivElement>(null);
  const accountPhase =
    nav.current.id === "signup" ? p.values.accountPhase : undefined;
  const profileArea = ["profile", "status"].includes(nav.current.id);

  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        if (target instanceof HTMLDetailsElement) target.open = true;
        target.scrollIntoView({ block: "start", behavior: "instant" });
        const focusTarget = target.querySelector<HTMLElement>("summary, h2");
        focusTarget?.focus({ preventScroll: true });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    scrollPanel.current?.scrollTo({ top: 0, behavior: "instant" });
    document
      .querySelector<HTMLHeadingElement>("h1")
      ?.focus({ preventScroll: true });
  }, [nav.current.id, location.hash, accountPhase]);

  const toggleLanguage = () => {
    setLocale(locale === "en" ? "ar" : "en");
  };

  return (
    <div
      className={`reg-shell-page ${auth ? "auth-layout" : ""} ${profileArea ? "profile-layout" : ""}`}
      dir={locale === "ar" ? "rtl" : "ltr"}
    >
      {/* Decorative Silk Strands in the empty margins on wide screens */}
      <LanguageSilkStrands />

      {/* Header (same on every registration screen) */}
      <header
        className="reg-topbar"
        style={{
          background: "transparent",
          borderBottom: "none",
          boxShadow: "none",
          backdropFilter: "none",
          WebkitBackdropFilter: "none",
        }}
      >
        <div className="reg-topbar-inner">
          <button
            type="button"
            className="reg-wordmark"
            onClick={() => nav.go(guestPreview ? "jobs" : "signup")}
            aria-label={t("app")}
          >
            <img
              src="/brand/logo-mark.png"
              alt=""
              className="reg-logo-mark"
              width="28"
              height="35"
            />
            <span className="reg-brand-title">
              {locale === "ar" ? "مطلوب" : "Matloob"}
            </span>
          </button>

          <div className="reg-header-actions">
            {!guestPreview && <PreviewToolbar />}

            {/* Pill language switch matching PublicShell */}
            <button
              type="button"
              className="public-lang-pill"
              onClick={toggleLanguage}
              aria-label={t("language")}
            >
              <Globe2 size={15} />
              <span>{locale === "en" ? "العربية" : "English"}</span>
            </button>

            {guestPreview ? (
              <>
                <Link className="reg-signin-link" to="/jobs">{t("jobsList")}</Link>
                <Link
                  className="reg-signin-link"
                  to={profileArea ? "/preview/personal" : "/preview/profile"}
                >
                  {t(profileArea ? "exploreOnboarding" : "myProfile")}
                </Link>
              </>
            ) : (
              <button
                type="button"
                className="reg-signin-link"
                onClick={() => nav.go("login")}
              >
                {t("signInToYourAccount")}
              </button>
            )}

            {/* Help Button */}
            <button
              type="button"
              className="reg-help-btn"
              onClick={() => setHelp(true)}
              aria-label={t("help")}
            >
              <HelpCircle size={18} />
              <span>{t("help")}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Centered Main Area */}
      <div className="reg-main-column" ref={scrollPanel}>
        <div className={`reg-flow-wrap ${!auth ? "reg-flow-wrap--full" : ""}`}>
          {/* Stepper with numbered raised circles when not in auth/profile */}
          {!auth && !profileArea && (
            <div
              className="reg-stepper-wrapper"
              style={{ width: "100%", maxWidth: "680px", margin: "0 auto" }}
            >
              <RegistrationStepper
                steps={groups.map((item, idx) => ({
                  id: item.route,
                  label: t(item.label),
                  passed: group > idx || completedJourney,
                }))}
                currentStepIndex={group}
                allowStepJump={guestPreview}
                onStepClick={(idx) => {
                  nav.go(groups[idx].route);
                }}
              />
            </div>
          )}

          {/* Profile Navigation if in profile view */}
          {profileArea && (
            <div className="reg-profile-nav-wrap">
              <ProfileNavigation />
            </div>
          )}

          {/* Centered / Full Width Form Card */}
          <main
            id="main-content"
            className={`reg-form-card ${auth ? "auth-main" : profileArea ? "profile-main" : "onboarding-main"} ${!auth ? "reg-form-card--full" : ""}`}
          >
            {guestPreview && <p className="guest-preview-note">{t("guestPreviewNotice")}</p>}
            {children}
          </main>
        </div>

        {/* Calm Footer */}
        <footer className={`reg-footer ${!auth ? "reg-footer--full" : ""}`}>
          <span>
            © {new Date().getFullYear()} {locale === "ar" ? "مطلوب · ليجند إيفينتس" : "Matloob · Legend Events"}
          </span>
          <button
            type="button"
            onClick={() => setHelp(true)}
            className="reg-footer-help"
          >
            {t("help")}
          </button>
        </footer>
      </div>

      {p.notice && (
        <div className="toast" role="status">
          <Check size={19} />
          <span>{t(p.notice)}</span>
          <button aria-label={t("close")} onClick={p.dismiss}>
            <X size={17} />
          </button>
        </div>
      )}

      {/* Help Dialog */}
      <Dialog open={help} onClose={() => setHelp(false)} title={t("help")}>
        <div className="p-5 text-sm leading-relaxed text-secondary space-y-2">
          <p>{t("helpDetails")}</p>
          <p className="text-xs text-muted">{t("previewBody")}</p>
        </div>
        <div className="p-5 pt-0 flex justify-end">
          <Button onClick={() => setHelp(false)}>{t("close")}</Button>
        </div>
      </Dialog>
    </div>
  );
}

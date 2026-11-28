import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Globe2, HelpCircle } from "lucide-react";
import { usePreferences } from "../stores/preferences";
import { useSession } from "../stores/session";
import { Button, Dialog } from "../components/ui/primitives";
import { JOBS_HOME } from "../features/onboarding/routing";
import { getSafeNext } from "../lib/safeNext";
import { guestPreview } from "../app/guestPreview";

export interface PublicShellProps {
  children: ReactNode;
}

export function PublicShell({ children }: PublicShellProps) {
  const { t, locale, setLocale } = usePreferences();
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateHeight = () => header.parentElement?.style.setProperty(
      "--public-header-height", `${header.offsetHeight}px`
    );
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const [helpOpen, setHelpOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);

  // Preserve safe next parameter if navigating into login / register
  const currentNext = getSafeNext(location.search);
  const nextQuery = currentNext ? `?next=${encodeURIComponent(currentNext)}` : "";

  const handleSignIn = () => {
    navigate(`/login${nextQuery}`);
  };

  const handleCreateAccount = () => {
    navigate(`/register${nextQuery}`);
  };

  const handleSessionAction = () => {
    // If access token is present, go to profile or continue registration
    navigate("/profile");
  };

  return (
    <div className="public-shell">
      {/* Top Bar */}
      <header ref={headerRef} className="public-topbar">
        <button
          type="button"
          className="public-wordmark"
          onClick={() => navigate(JOBS_HOME)}
          aria-label={t("app")}
        >
          <img
            src="/brand/logo-mark.png"
            alt=""
            className="public-logo-mark"
            width="46"
            height="46"
          />
          <span className="public-wordmark-text">
            <strong>{t("app")}</strong>
            <small>{t("by")}</small>
          </span>
        </button>

        <div className="public-topbar-actions">
          {/* Language Toggle Button */}
          <button
            type="button"
            className="public-lang-pill"
            onClick={() => setLocale(locale === "en" ? "ar" : "en")}
            aria-label={t("language")}
          >
            <Globe2 size={15} />
            <span>{locale === "en" ? "العربية" : "English"}</span>
          </button>

          {guestPreview ? (
            <>
              <Link className="public-signin-btn" to="/preview/profile">
                {t("myProfile")}
              </Link>
              <Link className="public-create-btn" to="/preview/personal">
                {t("exploreOnboarding")}
              </Link>
            </>
          ) : session.kind === "access" ? (
            <Button variant="primary" onClick={handleSessionAction}>
              {t("myProfile")}
            </Button>
          ) : (
            <>
              <button
                type="button"
                className="public-signin-btn"
                onClick={handleSignIn}
              >
                {t("signin")}
              </button>
              <button
                type="button"
                className="public-create-btn"
                onClick={handleCreateAccount}
              >
                {t("createAccount")}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main id="main-content" className="public-main">
        {children}
      </main>

      {/* Footer */}
      <footer className="public-footer">
        <div className="public-footer-left">
          <span>
            © {new Date().getFullYear()} {t("app")}
          </span>
          <span>·</span>
          <span>{t("by")}</span>
        </div>

        <div className="public-footer-links">
          <button
            type="button"
            className="public-footer-link"
            onClick={() => setHelpOpen(true)}
          >
            <HelpCircle size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 4 }} />
            {t("registrationHelp")}
          </button>
          <span>·</span>
          <button
            type="button"
            className="public-footer-link"
            onClick={() => setPrivacyOpen(true)}
          >
            {t("privacyPolicy")}
          </button>
          <span>·</span>
          <button
            type="button"
            className="public-footer-link"
            onClick={() => setTermsOpen(true)}
          >
            {t("termsOfService")}
          </button>
        </div>
      </footer>

      {/* Help Dialog */}
      <Dialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t("registrationHelp")}
      >
        <p style={{ marginTop: 8, marginBottom: 20 }}>{t("publicHelpDesc")}</p>
        <p style={{ marginBottom: 24, fontSize: 13, color: "var(--secondary)" }}>
          {t("registrationHelpLive")}
        </p>
        <Button onClick={() => setHelpOpen(false)}>{t("close")}</Button>
      </Dialog>

      {/* Privacy Dialog */}
      <Dialog
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        title={t("privacyPolicy")}
      >
        <p style={{ marginTop: 8, marginBottom: 24 }}>{t("privacyDesc")}</p>
        <Button onClick={() => setPrivacyOpen(false)}>{t("close")}</Button>
      </Dialog>

      {/* Terms Dialog */}
      <Dialog
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        title={t("termsOfService")}
      >
        <p style={{ marginTop: 8, marginBottom: 24 }}>{t("termsDesc")}</p>
        <Button onClick={() => setTermsOpen(false)}>{t("close")}</Button>
      </Dialog>
    </div>
  );
}

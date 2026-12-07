import { guestPreview } from "../app/guestPreview";
import { PageMenu } from "../development/PageMenu";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link,useNavigate, useLocation } from "react-router-dom";
import { Globe2, HelpCircle } from "lucide-react";
import { usePreferences } from "../stores/preferences";
import { useSession } from "../stores/session";
import { Button, Dialog } from "../components/ui/primitives";
import { JOBS_HOME } from "../features/onboarding/routing";
import { getSafeNext } from "../lib/safeNext";
import { AccountMenu } from "./AccountMenu";
import { refreshAccess } from "../api/client";
import { session as sessionStore } from "../stores/session";

export interface PublicShellProps {
  children: ReactNode;
  preview?: "signed-in" | "signed-out";
}

export function PublicShell({ children, preview }: PublicShellProps) {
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

  useEffect(() => {
    if (!preview && sessionStore.get().kind === "anonymous") void refreshAccess().catch(() => {});
  }, [preview]);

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

        {location.pathname.startsWith("/events") && (preview ? preview === "signed-in" : session.kind === "access") && <nav className="ev-site-nav" aria-label={locale==="ar"?"التنقل الرئيسي":"Main navigation"}>
          <Link to="/jobs">{locale==="ar"?"البحث عن وظائف":"Find Jobs"}</Link>
          <Link to="/events" aria-current="true">{locale==="ar"?"استكشف الفعاليات":"Explore Events"}</Link>
          <Link to="/applications">{locale==="ar"?"طلباتي":"My Applications"}</Link>
          <Link to="/profile">{locale==="ar"?"ملفي":"My Profile"}</Link>
        </nav>}
        <div className="public-topbar-actions">
            {(guestPreview || import.meta.env.DEV) && <PageMenu />}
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

          {(preview ? preview === "signed-in" : session.kind === "access") ? (
            <AccountMenu preview={!!preview} />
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
                {t("signUpAction")}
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

        <div className="public-footer-links"><Link className="public-footer-link" to="/policies">{locale==="ar"?"السياسات":"Policies"}</Link>
          <button
            type="button"
            className="public-footer-link"
            onClick={() => setHelpOpen(true)}
          >
            <HelpCircle size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 4 }} />
            {t("registrationHelp")}
          </button>
          <span>·</span>
          <Link className="public-footer-link" target="_blank" rel="noopener noreferrer" to={"/policy/privacy?lang="+locale}>{t("privacyPolicy")}</Link>
          <span>·</span>
          <Link className="public-footer-link" target="_blank" rel="noopener noreferrer" to={"/policy/terms?lang="+locale}>{t("termsOfService")}</Link>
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

    </div>
  );
}

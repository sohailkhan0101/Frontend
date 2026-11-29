import { PageMenu } from "../development/PageMenu";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Globe2, HelpCircle, LogOut } from "lucide-react";
import { loginApi } from "../api/login.api";
import { session, useSession } from "../stores/session";
import { useApiTask } from "../hooks/useApiTask";
import { usePreferences } from "../stores/preferences";
import { Button, Dialog } from "../components/ui/primitives";
import { RegistrationError } from "../features/auth/RegistrationError";
import { LanguageSilkStrands } from "../features/auth/LanguageSilkStrands";

/**
 * Universal registration & onboarding shell matching the Browse Jobs design language:
 * - Page background #f7f8fc with corner silk ribbons
 * - Header with logo mark + Matloob on start side, EN | عربي pill + Sign in link on end side
 * - Centered max-width container with generous padding
 * - Centered tinted 24px card
 */
export function AccountShell({
  children,
  sidebar,
  contentHeader,
  profile = false,
  fullWidth,
  registration = false,
}: {
  children: ReactNode;
  sidebar?: ReactNode;
  contentHeader?: ReactNode;
  profile?: boolean;
  fullWidth?: boolean;
  registration?: boolean;
}) {
  const { t, locale, setLocale } = usePreferences();
  const active = useSession();
  const task = useApiTask();
  const query = useQueryClient();
  const [help, setHelp] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    scroll.current?.querySelector("main")?.scrollTo({ top: 0, behavior: "instant" });
    if (!location.hash) return;
    const reveal = () => {
      const target = document.getElementById(location.hash.slice(1));
      if (!target) return false;
      if (target instanceof HTMLDetailsElement) target.open = true;
      target.scrollIntoView({ block: "start" });
      return true;
    };
    if (reveal()) return;
    const observer = new MutationObserver(() => {
      if (reveal()) observer.disconnect();
    });
    if (scroll.current) {
      observer.observe(scroll.current, { childList: true, subtree: true });
    }
    return () => observer.disconnect();
  }, [location.pathname, location.hash]);

  const toggleLanguage = () => {
    setLocale(locale === "en" ? "ar" : "en");
  };

  const isAuthPage =
    location.pathname.includes("/login") ||
    location.pathname.includes("/forgot") ||
    location.pathname.includes("/register") ||
    location.pathname.includes("/phone-login") ||
    location.pathname.includes("/start");

  const confirmation = location.pathname === "/confirmation";
  const ribbonsBelowHeader = registration || confirmation || profile;

  return (
    <div
      className={`reg-shell-page ${sidebar || registration || profile ? "" : "auth-layout"} ${profile ? "profile-layout" : ""} ${registration ? "registration-layout" : ""} ${confirmation ? "confirmation-layout" : ""}`}
      dir={locale === "ar" ? "rtl" : "ltr"}
    >
      {!ribbonsBelowHeader && <LanguageSilkStrands />}

      {/* Header (same on every registration screen) */}
      <header className="reg-topbar">
        <div className="reg-topbar-inner">
          {/* Logo mark + "Matloob" on start side */}
          <button
            type="button"
            className="reg-wordmark"
            onClick={() => navigate("/register")}
            aria-label={t("app")}
          >
            <img
              src="/brand/logo-mark.png"
              alt=""
              className="reg-logo-mark"
              width="34"
              height="42"
            />
            <span className="reg-brand-title">
              {locale === "ar" ? "مطلوب" : "Matloob"}
            </span>
          </button>

          {/* End side actions */}
          <div className="reg-header-actions">
            {import.meta.env.DEV && <PageMenu />}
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

            {/* Authenticated Sign out or Unauthenticated Sign in */}
            {active.kind === "access" ? (
              <Button
                variant="ghost"
                className="reg-signin-btn"
                disabled={task.busy}
                onClick={() =>
                  void task.run(async () => {
                    await loginApi.logout();
                    session.clear();
                    query.clear();
                    navigate("/login", { replace: true });
                  })
                }
              >
                <LogOut size={16} />
                <span>{t("signOut")}</span>
              </Button>
            ) : isAuthPage && location.pathname !== "/login" ? (
              <button
                type="button"
                className="reg-signin-link"
                onClick={() => navigate("/login")}
              >
                {t("signInToYourAccount") || "Sign in"}
              </button>
            ) : isAuthPage && location.pathname === "/login" ? (
              <button
                type="button"
                className="reg-signin-link"
                onClick={() => navigate("/register")}
              >
                {t("createAccount") || "Create account"}
              </button>
            ) : null}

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

      {/* Scrollable Container with Full Width / Responsive Content */}
      {(() => {
        const isFullWidth =
          fullWidth ??
          (location.pathname.startsWith("/onboarding") ||
            profile ||
            location.pathname === "/confirmation");

        return (
          <div className="reg-main-column" ref={scroll}>
            {ribbonsBelowHeader && <LanguageSilkStrands />}
            <div
              className={`reg-flow-wrap ${isFullWidth ? "reg-flow-wrap--full" : ""}`}
            >
              {/* Stepper or Header above the card - kept to original 680px length */}
              {contentHeader && (
                <div className="reg-stepper-wrapper">
                  {contentHeader}
                </div>
              )}

              {/* Sidebar / Navigation area if passed (e.g. Profile navigation) */}
              {sidebar && <div className="reg-sidebar-area">{sidebar}</div>}

              {/* Form Card (Full width on onboarding, centered on auth) */}
              <main
                id="main-content"
                className={`reg-form-card ${
                  profile
                    ? "profile-main"
                    : registration || sidebar
                      ? "onboarding-main"
                      : "auth-main"
                } ${isFullWidth ? "reg-form-card--full" : ""}`}
              >
                <RegistrationError error={task.error} />
                {children}
              </main>
            </div>

            {/* Calm Footer */}
            <footer
              className={`reg-footer ${isFullWidth ? "reg-footer--full" : ""}`}
            >
              <span>
                © {new Date().getFullYear()}{" "}
                {locale === "ar"
                  ? "مطلوب · ليجند إيفينتس"
                  : "Matloob · Legend Events"}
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
        );
      })()}

      {/* Help Dialog */}
      <Dialog open={help} onClose={() => setHelp(false)} title={t("help")}>
        <div className="p-5 text-sm leading-relaxed text-secondary">
          <p>{t("registrationHelpLive")}</p>
        </div>
        <div className="p-5 pt-0 flex justify-end">
          <Button onClick={() => setHelp(false)}>{t("close")}</Button>
        </div>
      </Dialog>
    </div>
  );
}

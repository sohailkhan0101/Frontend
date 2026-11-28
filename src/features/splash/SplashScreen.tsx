import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { usePreferences } from "../../stores/preferences";
import { CLIENT_CONFIG } from "../jobs/clientConfig";

export const SPLASH_STORAGE_KEY = "splash_seen";

export interface SplashScreenProps {
  /** Optional override for minimum display duration in milliseconds (default: 2000ms >= 1.8s) */
  minDurationMs?: number;
  /** Optional ready signal (e.g. from session refresh / font loading in future stage) */
  ready?: boolean;
  /** Custom destination override (defaults to calling nextAfterSplash()) */
  destination?: string;
  /** Force display in preview mode even if seen in session */
  preview?: boolean;
}

export function SplashScreen({
  minDurationMs = 2000,
  ready = true,
  destination = "/jobs?langSelect=1",
  preview = false,
}: SplashScreenProps) {
  const navigate = useNavigate();
  const targetDestination = destination;
  const { t, locale } = usePreferences();
  const [progress, setProgress] = useState(0);
  const [messageIndex, setMessageIndex] = useState(0);
  const startTime = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);

  // Rotating bilingual message pairs (English above Arabic)
  const messagePairs = [
    {
      en: "Finding jobs near you",
      ar: "جارِ البحث عن وظائف قريبة منك",
    },
    {
      en: "Getting your profile ready",
      ar: "جارِ تجهيز ملفك التعريفي",
    },
    {
      en: "Almost there",
      ar: "أوشكنا على الانتهاء",
    },
  ];

  // Outlined role pills at the bottom
  const rolePills =
    locale === "ar"
      ? [t("roleUshers"), t("roleCrew"), t("roleDrivers"), t("roleSecurity")]
      : ["Ushers", "Crew", "Drivers", "Security"];

  // Immediate skip if already seen in current session (unless in dev preview or always-splash mode)
  useEffect(() => {
    if (preview) return;
    if (CLIENT_CONFIG.SPLASH_FREQUENCY === "session") {
      try {
        const seen = sessionStorage.getItem(SPLASH_STORAGE_KEY);
        if (seen === "true") {
          navigate(targetDestination, { replace: true });
          return;
        }
      } catch {
        /* ignore */
      }
    }
  }, [navigate, preview, targetDestination]);

  // Smooth progress animation and message rotation
  useEffect(() => {
    const start = Date.now();
    startTime.current = start;

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const rawPct = Math.min(100, Math.round((elapsed / minDurationMs) * 100));

      setProgress(rawPct);

      if (rawPct < 40) {
        setMessageIndex(0);
      } else if (rawPct < 80) {
        setMessageIndex(1);
      } else {
        setMessageIndex(2);
      }

      // Settle and proceed once min duration has passed and ready is true
      if (elapsed >= minDurationMs && ready) {
        clearInterval(interval);
        try {
          sessionStorage.setItem(SPLASH_STORAGE_KEY, "true");
        } catch {
          /* ignore */
        }
        if (!preview) {
          navigate(targetDestination, { replace: true });
        }
      }
    }, 40);

    timerRef.current = interval;

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [minDurationMs, navigate, preview, ready, targetDestination]);

  const activeMessage = messagePairs[messageIndex];

  return (
    <div data-surface="splash" className="splash-screen">
      {/* Corner silk ribbons */}
      <img
        src="/brand/ribbon-tl.webp"
        alt=""
        className="splash-corner-ribbon splash-corner-tl"
        aria-hidden="true"
      />
      <img
        src="/brand/ribbon-tr.webp"
        alt=""
        className="splash-corner-ribbon splash-corner-tr"
        aria-hidden="true"
      />
      <img
        src="/brand/ribbon-bl.webp"
        alt=""
        className="splash-corner-ribbon splash-corner-bl"
        aria-hidden="true"
      />
      <img
        src="/brand/ribbon-br.webp"
        alt=""
        className="splash-corner-ribbon splash-corner-br"
        aria-hidden="true"
      />

      <main className="splash-container">
        {/* Centered Logo with NO halo */}
        <div className="splash-logo-wrap">
          <img
            src="/brand/logo.png"
            alt="Legend Group · مجموعة ليجند"
            className="splash-logo-full"
            width="180"
            height="149"
          />
        </div>

        {/* Short Centered Progress Bar (326px) with NO visible percentage */}
        <section
          className="splash-progress-section"
          aria-label="Loading progress"
        >
          <div
            className="splash-progress-track"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${progress}%`}
          >
            <div
              className="splash-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Centered English and Arabic messages beneath progress bar */}
          <div
            className="splash-messages-group"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="splash-message-en">{activeMessage.en}</span>
            <span className="splash-message-ar" lang="ar" dir="rtl">
              {activeMessage.ar}
            </span>
          </div>
        </section>
      </main>

      {/* Small outlined pills at the bottom */}
      <footer
        className="splash-role-pills"
        aria-label={locale === "ar" ? "أدوار العمل" : "Event roles"}
      >
        {rolePills.map((role) => (
          <span key={role} className="splash-pill">
            {role}
          </span>
        ))}
      </footer>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CLIENT_CONFIG } from "../jobs/clientConfig";

export const SPLASH_STORAGE_KEY = "splash_seen";

export interface SplashScreenProps {
  /** Optional override for minimum display duration in milliseconds (default: 2000ms >= 1.8s) */
  minDurationMs?: number;
  /** Optional ready signal (e.g. from session refresh / font loading in future stage) */
  ready?: boolean;
  /** Custom destination override (defaults to the jobs language chooser) */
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
  const [elapsed, setElapsed] = useState(false);
  const [alreadySeen] = useState(() => {
    if (preview || CLIENT_CONFIG.SPLASH_FREQUENCY !== "session") return false;
    try {
      return sessionStorage.getItem(SPLASH_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (alreadySeen || preview) return;
    const timer = window.setTimeout(() => setElapsed(true), minDurationMs);
    return () => window.clearTimeout(timer);
  }, [alreadySeen, minDurationMs, preview]);

  useEffect(() => {
    if (preview || (!alreadySeen && !(elapsed && ready))) return;
    try {
      sessionStorage.setItem(SPLASH_STORAGE_KEY, "true");
    } catch {
      /* The entry flow also works with storage disabled. */
    }
    navigate(destination, { replace: true });
  }, [alreadySeen, destination, elapsed, navigate, preview, ready]);

  if (alreadySeen) return null;

  return (
    <main data-surface="splash" aria-label="Matloob · مطلوب">
      <img
        className="splash-logo-full"
        src="/brand/logo.png"
        alt="Legend Group · مجموعة ليجند"
        width="992"
        height="821"
      />
    </main>
  );
}

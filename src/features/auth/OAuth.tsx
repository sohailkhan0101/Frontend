import { guestPreview } from "../../app/guestPreview";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { loginApi } from "../../api/login.api";
import { ApiError } from "../../api/client";
import { usePreferences } from "../../stores/preferences";
import { Alert, Button } from "../../components/ui/primitives";
import { loginDestination } from "./SessionStart";

type Provider = "google" | "apple";

export function ProviderButtons({
  disabled,
  beforeStart,
  link = false,
}: {
  disabled?: boolean;
  beforeStart?: () => void;
  link?: boolean;
}) {
  const { locale, t } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<
    "providerUnavailable" | "oauthSignInAgain" | null
  >(null);
  const navigate = useNavigate();
  async function start(provider: Provider) {
    if (guestPreview) { navigate("/oauth-email"); return; }
    setBusy(true);
    setFailed(null);
    try {
      beforeStart?.();
      const base = import.meta.env.VITE_API_BASE_URL;
      if (!base) throw new Error();
      const url = link
        ? new URL(
            (await loginApi.linkOAuth(provider, locale)).authorization_url,
          )
        : new URL(
            base.replace(/\/$/, "") + "/auth/oauth/" + provider + "/authorize",
            location.origin,
          );
      if (!link) url.searchParams.set("preferred_locale", locale);
      if (!["https:", "http:"].includes(url.protocol)) throw new Error();
      location.assign(url.href);
    } catch (problem) {
      setFailed(
        problem instanceof ApiError &&
          problem.code === "oauth_reauthentication_required"
          ? "oauthSignInAgain"
          : "providerUnavailable",
      );
      setBusy(false);
    }
  }
  return (
    <>
      <div className="social-buttons">
        {(["google", "apple"] as const).map((provider) => (
          <Button
            key={provider}
            variant="secondary"
            disabled={disabled || busy}
            onClick={() => void start(provider)}
          >
            {t(provider)}
          </Button>
        ))}
      </div>
      {failed && (
        <Alert>
          {t(failed)}{" "}
          {failed === "oauthSignInAgain" && (
            <Button onClick={() => navigate("/login")}>{t("signin")}</Button>
          )}
        </Alert>
      )}
    </>
  );
}

export function OAuthCallback() {
  const navigate = useNavigate();
  const query = useQueryClient();
  const [params] = useState(() => {
    const url = new URL(location.href);
    return url.searchParams.has("code") || url.searchParams.has("error")
      ? url.searchParams
      : new URLSearchParams(url.hash.slice(1));
  });
  const code = params.get("code");
  const [state, setState] = useState<"working" | "email" | "failed" | "link">(
    "working",
  );

  const pending = useRef<ReturnType<typeof loginApi.exchangeOAuth> | null>(
    null,
  );
  const [attempt, setAttempt] = useState<{ email: string }>();
  useEffect(() => {
    window.history.replaceState(window.history.state, "", location.pathname);
    if (!code || code.length < 40 || code.length > 128 || params.has("error")) {
      setState(
        params.get("error") === "oauth_account_link_required"
          ? "link"
          : "failed",
      );
      return;
    }
    let active = true;
    // React StrictMode replays effects. Both subscriptions share the one-time exchange.
    pending.current ??= loginApi.exchangeOAuth(code, attempt?.email);
    void pending.current
      .then(async (value) => {
        if (!active) return;
        query.clear();
        const path = await loginDestination(value);
        if (active) navigate(path, { replace: true });
      })
      .catch((error) => {
        if (active)
          setState(
            error instanceof ApiError &&
              (error.code.includes("email_required") || error.fields.email)
              ? "email"
              : error instanceof ApiError &&
                  error.code === "oauth_account_link_required"
                ? "link"
                : "failed",
          );
      });
    return () => {
      active = false;
    };
  }, [code, params, attempt, navigate, query]);
  return (
    <OAuthResult
      state={state}
      onEmail={(email) => {
        pending.current = null;
        setState("working");
        setAttempt({ email });
      }}
    />
  );
}

export function OAuthResult({
  state,
  onEmail,
}: {
  state: "working" | "email" | "failed" | "link";
  onEmail: (email: string) => void;
}) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  return (
    <div className="auth-content form-stack">
      <h1>{t("signin")}</h1>
      {state === "working" && <p role="status">{t("working")}</p>}
      {(state === "failed" || state === "link") && (
        <>
          <Alert>
            {t(state === "link" ? "oauthLinkRequired" : "oauthFailure")}
          </Alert>
          <Button onClick={() => navigate("/login", { replace: true })}>
            {t("signin")}
          </Button>
        </>
      )}
      {state === "email" && (
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            onEmail(email.trim());
          }}
        >
          <label>
            {t("oauthEmail")}
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <Button type="submit">{t("continue")}</Button>
        </form>
      )}
    </div>
  );
}

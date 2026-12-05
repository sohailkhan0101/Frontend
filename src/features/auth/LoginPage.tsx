import { guestPreview } from "../../app/guestPreview";
import { RegistrationError } from "./RegistrationError";
import { ProviderButtons } from "./OAuth";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Mail, Smartphone, LockKeyhole } from "lucide-react";
import type { CountryCode } from "libphonenumber-js";
import { loginApi } from "../../api/login.api";
import { ApiError, apiError, refreshAccess } from "../../api/client";
import { authApi } from "../../api/auth.api";
import { session } from "../../stores/session";
import { usePreferences } from "../../stores/preferences";
import { useApiTask } from "../../hooks/useApiTask";
import { SaveFeedback } from "../../components/forms/SaveFeedback";
import { PageHeading } from "../../components/common/PageHeading";
import {
  Alert,
  Button,
  Input,
  PasswordInput,
} from "../../components/ui/primitives";
import { PhoneInput } from "../../components/forms/PhoneInput";
import { OtpInput } from "../../components/forms/OtpInput";
import { ResendCode } from "../../components/forms/ResendCode";
import {
  codeSchema,
  emailSchema,
  registerFormSchema,
  validPhone,
} from "../../schemas/registration.schema";
import { loginDestination } from "./SessionStart";
type Mode = "login" | "phone" | "forgot" | "change";
export function LoginPage({ mode }: { mode: Mode }) {
  const { t } = usePreferences(),
    navigate = useNavigate(),
    task = useApiTask(),
    query = useQueryClient();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [current, setCurrent] = useState(""),
    [phone, setPhone] = useState(""),
    [country, setCountry] = useState<CountryCode>("SA"),
    [sent, setSent] = useState(false),
    [code, setCode] = useState(""),
    [destination, setDestination] = useState(""),
    [done, setDone] = useState(false);
  const [deadline, setDeadline] = useState(0),
    [now, setNow] = useState(Date.now());
  const [ready, setReady] = useState(mode !== "change" || guestPreview);
  const [restoreError, setRestoreError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (mode !== "change" || guestPreview) return;
    setRestoreError(null);
    let active = true;
    void (async () => {
      if (session.get().kind === "anonymous") await refreshAccess();
      await authApi.me();
      if (active) setReady(true);
    })().catch((problem) => {
      if (!active) return;
      const failure = apiError(problem);
      if (failure.status === 401) navigate("/login", { replace: true });
      else setRestoreError(failure);
    });
    return () => {
      active = false;
    };
  }, [mode, navigate, attempt]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(
    task.seconds,
    Math.max(0, Math.ceil((deadline - now) / 1000)),
  );
  const cooldown = (wait = 60) => {
    setNow(Date.now());
    setDeadline(Date.now() + Math.max(0, wait) * 1000);
  };
  async function requestLoginCode(number: string) {
    try {
      const result = await loginApi.requestPhone(number);
      cooldown(result.resend_after ?? 60);
    } catch (problem) {
      const failure = apiError(problem);
      if (failure.code !== "otp_resend_cooldown") throw failure;
      cooldown(failure.retryAfter || 60);
      // The previous code can still be verified while resending is disabled.
      task.setError(failure);
    }
    setPhone(number);
    setSent(true);
  }
  async function submit() {
    await task.run(async () => {
      if (mode === "login") {
        const address = emailSchema.safeParse(email);
        if (!address.success || !password.trim())
          throw new ApiError("auth_fields_invalid", 422);
        const value = await loginApi.login(address.data, password);
        setPassword("");
        query.clear();
        navigate(await loginDestination(value));
      }
      if (mode === "phone") {
        if (!sent) {
          if (seconds) return;
          let formatted: string;
          try {
            formatted = validPhone(phone, country);
          } catch {
            throw new ApiError("phone_invalid", 422);
          }
          await requestLoginCode(formatted);
        } else {
          if (!codeSchema.safeParse(code).success)
            throw new ApiError("invalid_otp", 422);
          const value = await loginApi
            .verifyPhone(phone, code)
            .catch((problem) => {
              const failure = apiError(problem);
              if (
                failure.code === "otp_expired" ||
                failure.code === "otp_locked"
              ) {
                setCode("");
                setSent(false);
                cooldown(failure.retryAfter);
              }
              throw failure;
            });
          setCode("");
          query.clear();
          setDestination(await loginDestination(value));
        }
      }
      if (mode === "forgot") {
        const address = emailSchema.safeParse(email);
        if (!address.success) throw new ApiError("auth_fields_invalid", 422);
        if (!sent) {
          await loginApi.forgot(address.data);
          setEmail(address.data);
          setSent(true);
          cooldown();
        } else {
          if (
            !codeSchema.safeParse(code).success ||
            !registerFormSchema.shape.password.safeParse(password).success ||
            password !== confirmation
          )
            throw new ApiError("auth_fields_invalid", 422);
          await loginApi.reset(email, code, password);
          session.clear();
          query.clear();
          setCode("");
          setPassword("");
          setConfirmation("");
          setDone(true);
        }
      }
      if (mode === "change") {
        if (
          !current ||
          !registerFormSchema.shape.password.safeParse(password).success ||
          password !== confirmation
        )
          throw new ApiError("auth_fields_invalid", 422);
        if (!guestPreview) await loginApi.changePassword(current, password);
        session.clear();
        query.clear();
        setCurrent("");
        setPassword("");
        setConfirmation("");
        setDone(true);
      }
    });
  }
  async function resend() {
    if (seconds || task.busy || destination) return;
    await task.run(async () => {
      setCode("");
      if (mode === "phone") {
        await requestLoginCode(phone);
      } else {
        await loginApi.forgot(email);
        cooldown();
      }
    });
  }
  const reset = mode === "forgot" && sent;
  if (restoreError)
    return (
      <>
        <RegistrationError error={restoreError} />
        <Button onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</Button>
      </>
    );
  if (!ready) return <p role="status">{t("working")}</p>;
  const title =
    mode === "change"
      ? "newPassword"
      : mode === "phone"
        ? "phoneLogin"
        : reset
          ? "reset"
          : mode === "forgot"
            ? "forgotTitle"
            : "login";
  return (
    <div className="auth-content">
      <PageHeading
        title={t(title)}
        body={t(
          mode === "phone"
            ? "phoneLoginBody"
            : reset
              ? "resetCombinedBody"
              : mode === "forgot"
                ? "forgotBody"
                : mode === "change"
                  ? "resetChooseBody"
                  : "loginBody",
        )}
        icon={
          mode === "phone" ? (
            <Smartphone size={25} />
          ) : reset || mode === "change" ? (
            <LockKeyhole size={25} />
          ) : (
            <Mail size={25} />
          )
        }
      />
      <SaveFeedback task={task} />
      {done ? (
        <>
          <Alert tone="success">{t("livePasswordChanged")}</Alert>
          <Button onClick={() => navigate("/login")}>{t("signin")}</Button>
        </>
      ) : (
        <>
          {reset && (
            <div className="email-contact-summary reset-email-summary">
              <div>
                <span>{t("email")}</span>
                <strong dir="ltr">{email}</strong>
              </div>
            </div>
          )}
          <form
            className="form-stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <fieldset
              className="screen-fieldset form-stack"
              disabled={task.busy || !!destination}
            >
              {mode === "phone" ? (
                !sent ? (
                  <PhoneInput
                    label={t("phone")}
                    value={phone}
                    country={country}
                    onChange={(value, next) => {
                      setPhone(value);
                      setCountry(next);
                    }}
                  />
                ) : (
                  <div className="email-contact-summary">
                    <strong dir="ltr">{phone}</strong>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setSent(false);
                        setCode("");
                      }}
                    >
                      {t("changePhone")}
                    </Button>
                  </div>
                )
              ) : (
                mode !== "change" &&
                !reset && (
                  <Input
                    required
                    label={t("email")}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                )
              )}
              {((mode === "phone" && sent) || reset) && (
                <OtpInput value={code} onChange={setCode} />
              )}
              {mode === "change" && (
                <PasswordInput
                  required
                  label={t("currentPassword")}
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
              )}
              {(mode === "login" || reset || mode === "change") && (
                <PasswordInput
                  required
                  label={t(mode === "login" ? "password" : "newPassword")}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
              {(reset || mode === "change") && (
                <PasswordInput
                  required
                  label={t("confirmPassword")}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              )}
              {mode === "login" && (
                <button
                  type="button"
                  className="text-link align-end"
                  onClick={() => navigate("/forgot-password")}
                >
                  {t("forgot")}
                </button>
              )}
              <Button
                className="full-width"
                type="submit"
                disabled={
                  task.seconds > 0 || (mode === "phone" && !sent && seconds > 0)
                }
              >
                {t(
                  mode === "phone"
                    ? sent
                      ? "verify"
                      : "requestOtp"
                    : reset || mode === "change"
                      ? "reset"
                      : mode === "forgot"
                        ? "sendCode"
                        : "signin",
                )}
              </Button>
            </fieldset>
          </form>
          {sent && (mode === "phone" || mode === "forgot") && (
            <ResendCode
              seconds={Math.max(seconds, task.busy || !!destination ? 1 : 0)}
              onResend={() => void resend()}
            />
          )}
          {mode === "phone" && sent && (
            <>
              <Alert tone={destination ? "success" : "info"}>
                {t(destination ? "phoneVerified" : "phoneLoginCodeNotice")}
              </Alert>
              <Button
                className="full-width"
                disabled={!destination || task.busy}
                onClick={() => navigate(destination)}
              >
                {t("continue")}
              </Button>
            </>
          )}
          {mode === "login" && (
            <>
              <div className="divider">
                <span>{t("or")}</span>
              </div>
              <ProviderButtons disabled={task.busy} />
              <Button
                className="full-width"
                variant="secondary"
                onClick={() => navigate("/phone-login")}
              >
                <Smartphone size={17} />
                {t("phoneLogin")}
              </Button>
            </>
          )}
          <p className="auth-switch">
            <button
              className="text-link"
              onClick={() =>
                navigate(mode === "login" ? "/register" : "/login")
              }
            >
              {t(mode === "login" ? "createAccount" : "signin")}
            </button>
          </p>
        </>
      )}
    </div>
  );
}

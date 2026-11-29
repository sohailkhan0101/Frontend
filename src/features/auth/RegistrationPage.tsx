import { ProviderButtons } from "./OAuth";
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Mail, MailCheck } from "lucide-react";
import { usePreferences } from "../../stores/preferences";
import { PageHeading } from "../../components/common/PageHeading";
import { Alert, Button } from "../../components/ui/primitives";
import { RegistrationForm } from "./RegistrationForm";
import { RegistrationContacts } from "./RegistrationContacts";
import { RegistrationError } from "./RegistrationError";
import { useRegistration } from "./useRegistration";
export function RegistrationPage() {
  const flow = useRegistration();
  const navigate = useNavigate();
  const openSignIn = () => navigate("/login");
  const { t } = usePreferences();
  const content = useRef<HTMLDivElement>(null);
  const phase = flow.expired
    ? "expired"
    : flow.ready
      ? "ready"
      : !flow.contacts
        ? "details"
        : flow.page;
  useEffect(() => {
    content.current
      ?.querySelector<HTMLElement>("h1")
      ?.focus({ preventScroll: true });
    content.current?.closest(".main-column")?.scrollTo({ top: 0 });
  }, [phase, flow.initializing]);
  useEffect(() => {
    if (flow.ready && !flow.initializing) {
      navigate("/start", { replace: true });
    }
  }, [flow.ready, flow.initializing, navigate]);
  if (flow.initializing)
    return (
      <div className="auth-content" aria-busy="true" role="status">
        {t("working")}
      </div>
    );
  return (
    <div className="auth-content account-inline" ref={content}>
      <PageHeading
        title={t(
          phase === "details"
            ? "signup"
            : phase === "phone"
              ? "phoneInlineTitle"
              : phase === "ready"
                ? "accountReady"
                : phase === "expired"
                  ? "expired"
                  : "emailVerify",
        )}
        body={t(
          phase === "details"
            ? "signupBody"
            : phase === "phone"
              ? "phoneInlineBody"
              : phase === "ready"
                ? "accountHandoff"
                : phase === "expired"
                  ? "accountSessionExpired"
                  : "emailInlineBody",
        )}
        icon={
          phase === "details" ? <Mail size={25} /> : <MailCheck size={27} />
        }
      />
      <RegistrationError error={flow.error} />
      {flow.expired ? (
        <Button onClick={openSignIn}>{t("signin")}</Button>
      ) : flow.uncertain || (flow.hasSession && !flow.contacts) ? (
        <div className="form-stack">
          <Alert>{t("contactSaveUncertain")}</Alert>
          <Button
            disabled={flow.busy || flow.retrySeconds > 0}
            onClick={() => void flow.reload()}
          >
            {t("reloadAccount")}
          </Button>
        </div>
      ) : flow.ready ? (
        <div className="form-stack">
          <div className="verification-success" role="status">
            <span>
              <CheckCircle2 size={27} />
            </span>
            <h2>{t("accountVerificationComplete")}</h2>
            <p>{t("accountProfileNext")}</p>
          </div>
          <Button onClick={() => navigate("/start")}>
            {t("startProfile")}
          </Button>
        </div>
      ) : flow.contacts ? (
        <RegistrationContacts
          key={flow.page}
          flow={flow}
          onComplete={() => {
            navigate("/start", { replace: true });
          }}
        />
      ) : (
        <>
          <RegistrationForm
            busy={flow.busy}
            retrySeconds={flow.retrySeconds}
            error={flow.error}
            onCreate={flow.create}
          />
          <div className="divider">
            <span>{t("or")}</span>
          </div>
          <ProviderButtons disabled={flow.busy} />
          <p className="auth-switch">
            {t("haveAccount")}{" "}
            <button
              className="text-link"
              disabled={flow.busy}
              onClick={openSignIn}
            >
              {t("signin")}
            </button>
          </p>
        </>
      )}
    </div>
  );
}

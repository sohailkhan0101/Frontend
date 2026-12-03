import { ApiError } from "../../api/client";
import { usePreferences } from "../../stores/preferences";
import type { MessageKey } from "../../i18n/messages";
import { useEffect, useRef } from "react";
export function RegistrationError({
  error,
  reveal = true,
}: {
  error: ApiError | null;
  reveal?: boolean;
}) {
  const { t, locale } = usePreferences();
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!error || !reveal) return;
    const frame = requestAnimationFrame(() => {
      const element = summary.current;
      if (!element) return;
      element.focus({ preventScroll: true });
      element.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [error, reveal]);
  if (!error) return null;
  let key: MessageKey = "accountApiError";
  if (error.code === "network_error") key = "accountNetworkError";
  if (
    ["api_not_configured", "invalid_response"].includes(error.code) ||
    error.status >= 500
  )
    key = "accountConfigurationError";
  if (error.code === "registration_conflict") key = "accountConflictError";
  if (error.code === "invalid_otp") key = "accountInvalidCode";
  if (error.code === "otp_expired") key = "accountExpiredCode";
  if (error.code === "about_not_complete") key = "aboutProgressPending";
  if (error.code === "skills_incomplete") key = "skillsIncomplete";
  if (error.code === "form_incomplete") key = "formIncomplete";
  if (error.code === "work_locations_incomplete")
    key = "workLocationsIncomplete";
  if (error.code === "work_progress_pending") key = "workProgressPending";
  if (error.code === "payment_invalid") key = "paymentInvalid";
  if (error.code === "auth_fields_invalid") key = "authFieldsInvalid";
  if (error.code === "phone_invalid") key = "phoneInvalid";
  if (error.status === 429) key = "accountRateLimited";
  if (error.code === "unknown_onboarding_step") key = "unknownOnboardingStep";
  if (
    ["email_delivery_unavailable", "whatsapp_delivery_unavailable"].includes(
      error.code,
    )
  )
    key = "otpDeliveryFailed";
  if (error.code === "otp_resend_cooldown") key = "otpCooldown";
  if (error.code === "otp_locked") key = "otpLocked";
  if (error.status === 401) key = "accountSessionExpired";
  if (error.code === "invalid_credentials") key = "invalidSignIn";
  if (error.code === "invalid_password_reset_code") key = "invalidResetCode";
  if (error.code === "current_password_incorrect")
    key = "incorrectCurrentPassword";
  if (error.code === "password_unchanged") key = "passwordMustDiffer";
  if (error.code === "account_unavailable") key = "unavailableAccount";
  if (error.safeMessage?.startsWith("Save your phone number"))
    key = "phoneRequiredByServer";
  return (
    <div
      ref={summary}
      tabIndex={-1}
      role="alert"
      className="registration-error"
    >
      <p>{t(key)}</p>
      {key === "accountApiError" && error.safeMessage && locale === "en" && (
        <p>{error.safeMessage}</p>
      )}
      {error.requestId && <small dir="ltr">{error.requestId}</small>}
    </div>
  );
}

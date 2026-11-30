import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { readPreference, usePreferences } from "../../stores/preferences";
import { Button, Input, PasswordInput } from "../../components/ui/primitives";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  registerFormSchema,
} from "../../schemas/registration.schema";
import type { Locale, MessageKey } from "../../i18n/messages";
import type { ApiError } from "../../api/client";
export function RegistrationForm({
  busy,
  retrySeconds,
  error,
  onCreate,
}: {
  busy: boolean;
  retrySeconds: number;
  error: ApiError | null;
  onCreate: (
    values: { email: string; password: string; preferred_locale: Locale },
    clear: () => void,
  ) => Promise<void>;
}) {
  const { locale, t } = usePreferences();
  const form = useForm({
    resolver: zodResolver(registerFormSchema),
    mode: "onTouched",
    defaultValues: {
      email: readPreference("matloob.registration.email") || "",
      password: "",
    },
  });
  const lengthHint = t("passwordLength")
    .replace("{min}", String(PASSWORD_MIN))
    .replace("{max}", String(PASSWORD_MAX));
  const emailError = form.formState.errors.email?.message;
  const passwordError = form.formState.errors.password?.message;
  return (
    <form
      className="form-stack"
      noValidate
      aria-busy={busy}
      onSubmit={form.handleSubmit(async (values) => {
        await onCreate({ ...values, preferred_locale: locale }, () =>
          form.resetField("password"),
        );
      })}
    >
      <Input
        label={t("email")}
        type="email"
        autoComplete="email"
        dir="ltr"
        required
        disabled={busy}
        placeholder={t("emailPlaceholder")}
        {...form.register("email", {
          onChange: (e) => {
            try {
              sessionStorage.setItem(
                "matloob.registration.email",
                e.target.value,
              );
            } catch {
              /* optional storage */
            }
          },
        })}
        error={
          emailError
            ? t(emailError as MessageKey)
            : error?.fields.email
              ? t("invalidEmail")
              : undefined
        }
      />
      <PasswordInput
        label={t("password")}
        autoComplete="new-password"
        required
        disabled={busy}
        {...form.register("password")}
        hint={lengthHint}
        error={
          passwordError
            ? passwordError === "passwordLength"
              ? lengthHint
              : t("requiredField")
            : error?.code === "password_policy_error" || error?.fields.password
              ? error.safeMessage || lengthHint
              : undefined
        }
      />
      <Button
        className="full-width"
        type="submit"
        disabled={busy || retrySeconds > 0}
      >
        {busy ? t("working") : t("createAccount")}
        {retrySeconds > 0 ? (
          ` · ${retrySeconds}s`
        ) : (
          <ArrowRight size={17} className="directional" />
        )}
      </Button>
    </form>
  );
}

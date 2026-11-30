import { session } from "../stores/session";
import { request } from "./client";
import {
  accessSchema,
  contactsSchema,
  currentUserSchema,
  dispatchSchema,
  progressSchema,
  registrationSchema,
  verificationSchema,
} from "../types/auth";
import { z } from "zod";
import type { Locale } from "../i18n/messages";

export const authApi = {
  setPreferredLocale: (preferred_locale: Locale) => {
    const kind = session.get().kind;
    return request(
      {
        method: "PATCH",
        url: "/auth/preferred-locale",
        data: { preferred_locale },
      },
      z.object({ preferred_locale: z.enum(["en", "ar"]) }),
      kind === "anonymous" ? "public" : kind,
    );
  },
  register: ({ email, password }: { email: string; password: string }) =>
    request(
      { method: "POST", url: "/auth/register", data: { email, password } },
      registrationSchema,
      "public",
    ),
  requestEmail: () =>
    request(
      { method: "POST", url: "/auth/otp/email/request", data: {} },
      dispatchSchema,
      "registration",
    ),
  verifyEmail: (code: string) =>
    request(
      { method: "POST", url: "/auth/otp/email/verify", data: { code } },
      verificationSchema,
      "registration",
    ),
  savePhone: (phone_e164: string) =>
    request(
      {
        method: "POST",
        url: "/auth/registration/contacts",
        data: { phone_e164 },
      },
      contactsSchema,
      "registration",
    ),
  changeEmail: (email: string) =>
    request(
      { method: "PATCH", url: "/auth/registration/contacts", data: { email } },
      contactsSchema,
      "registration",
    ),
  changePhone: (phone_e164: string) =>
    request(
      {
        method: "PATCH",
        url: "/auth/registration/contacts",
        data: { phone_e164 },
      },
      contactsSchema,
      "registration",
    ),
  requestPhone: () =>
    request(
      { method: "POST", url: "/auth/otp/phone/request" },
      dispatchSchema,
      "registration",
    ),
  verifyPhone: (code: string) =>
    request(
      { method: "POST", url: "/auth/otp/phone/verify", data: { code } },
      verificationSchema,
      "registration",
    ),
  exchange: () =>
    request(
      { method: "POST", url: "/auth/registration/exchange" },
      accessSchema,
      "registration",
    ),
  me: () => request({ url: "/auth/me" }, currentUserSchema, "access"),
  progress: (kind: "registration" | "access") =>
    request({ url: "/onboarding/me" }, progressSchema, kind),
};

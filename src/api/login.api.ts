import { z } from "zod";
import { request } from "./client";
import {
  accessSchema,
  registrationSchema,
  dispatchSchema,
} from "../types/auth";
import { noContent } from "./skills.api";
const loginSchema = z.union([
  registrationSchema.extend({
    access_type: z.literal("registration"),
    next_action: z.literal("verify_contacts"),
  }),
  accessSchema.extend({
    access_type: z.literal("access"),
    next_action: z.enum([
      "change_password",
      "check_registration_progress",
      "open_application",
    ]),
  }),
]);
const recoverySchema = z.object({ message: z.string() });
export const loginApi = {
  exchangeOAuth: (code: string, email?: string) =>
    request(
      { url: "/auth/oauth/exchange", method: "POST", data: { code, email } },
      loginSchema,
      "public",
    ),
  linkOAuth: (provider: "google" | "apple", preferred_locale: string) =>
    request(
      {
        url: `/auth/oauth/${provider}/link`,
        method: "POST",
        data: { preferred_locale },
      },
      z.object({ authorization_url: z.url() }),
      "access",
    ),
  login: (email: string, password: string) =>
    request(
      { url: "/auth/login", method: "POST", data: { email, password } },
      loginSchema,
      "public",
    ),
  requestPhone: (phone: string) =>
    request(
      {
        url: "/auth/login/phone/request",
        method: "POST",
        data: { phone_e164: phone.replace(/\s/g, "") },
      },
      dispatchSchema,
      "public",
    ),
  verifyPhone: (phone: string, code: string) =>
    request(
      {
        url: "/auth/login/phone/verify",
        method: "POST",
        data: { phone_e164: phone.replace(/\s/g, ""), code },
      },
      loginSchema,
      "public",
    ),
  forgot: (email: string) =>
    request(
      { url: "/auth/password/forgot", method: "POST", data: { email } },
      recoverySchema,
      "public",
    ),
  reset: (email: string, code: string, new_password: string) =>
    request(
      {
        url: "/auth/password/reset",
        method: "POST",
        data: { email, code, new_password },
      },
      recoverySchema,
      "public",
    ),
  changePassword: (current_password: string, new_password: string) =>
    request(
      {
        url: "/auth/change-password",
        method: "POST",
        data: { current_password, new_password },
      },
      noContent,
      "access",
      false,
    ),
  logout: () =>
    request(
      { url: "/auth/logout", method: "POST" },
      noContent,
      "access",
      false,
    ),
};

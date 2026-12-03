import { z } from "zod";
import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";
import { formatPhoneForApi } from "../utils/phone";

export const PASSWORD_MIN =
  Number(import.meta.env.VITE_PASSWORD_MIN_LENGTH) || 12;
export const PASSWORD_MAX =
  Number(import.meta.env.VITE_PASSWORD_MAX_LENGTH) || 128;
export const emailSchema = z
  .string()
  .trim()
  .email("invalidEmail")
  .transform((value) => value.toLowerCase());
export const registerFormSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .refine((value) => value.trim().length > 0, "requiredField")
    .refine(
      (value) =>
        Array.from(value).length >= PASSWORD_MIN &&
        Array.from(value).length <= PASSWORD_MAX,
      "passwordLength",
    ),
});
export const codeSchema = z.string().regex(/^\d{6}$/, "otpLengthError");
export function validPhone(value: string, country: CountryCode) {
  const formatted = formatPhoneForApi(value, country);
  if (!parsePhoneNumberFromString(formatted)?.isValid())
    throw new Error("phoneInvalid");
  return formatted;
}

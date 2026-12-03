import { z } from "zod";
import { latestAdultBirthDate } from "../utils/birth-date";
import type { MessageKey } from "../i18n/messages";
export const aboutDefaults = {
  fullNameEn: "",
  fullNameAr: "",
  gender: "",
  birth: "",
  height: "",
  weight: "",
  nationality: "",
  residence: "",
  region: "",
  city: "",
  identityType: "nationalId",
  idNumber: "",
  identityExpiry: "",
  disability: "",
  chronic: "",
};
export type AboutValues = typeof aboutDefaults;
export function validDocumentNumber(type: string, raw: string) {
  const number = raw.toUpperCase().replace(/[ -]/g, "");
  return (
    raw.length <= 50 &&
    (type === "passport"
      ? /^[A-Z0-9]{4,20}$/.test(number)
      : /^\d{10}$/.test(number))
  );
}
export function validIdentityExpiry(
  date: string,
  required: boolean,
  today = new Date().toLocaleDateString("sv-SE"),
) {
  if (!date) return !required;
  return z.iso.date().safeParse(date).success && date >= today;
}
export function aboutSchema(
  t: (key: MessageKey) => string,
  identityRequired: boolean | ((value: AboutValues) => boolean),
) {
  const required = z.string().trim().min(1, t("requiredField"));
  const id = z.uuid(t("requiredField"));
  const quantity = (min: number, max: number, message: MessageKey) =>
    z
      .string()
      .refine(
        (value) =>
          /^\d+(\.\d{1,2})?$/.test(value) &&
          Number(value) >= min &&
          Number(value) <= max,
        t(message),
      );
  return z
    .object({
      fullNameEn: required,
      fullNameAr: required,
      gender: z
        .string()
        .refine(
          (value) => ["male", "female"].includes(value),
          t("requiredField"),
        ),
      birth: z.iso
        .date(t("validBirthDate"))
        .refine((date) => date <= latestAdultBirthDate(), t("minimumAge")),
      height: quantity(50, 250, "heightRange"),
      weight: quantity(20, 300, "weightRange"),
      nationality: id,
      residence: id,
      region: id,
      city: id,
      identityType: z
        .string()
        .refine(
          (value) => ["nationalId", "iqama", "passport"].includes(value),
          t("requiredField"),
        ),
      idNumber: z.string(),
      identityExpiry: z.string(),
      disability: z
        .string()
        .refine((value) => ["yes", "no"].includes(value), t("requiredField")),
      chronic: z
        .string()
        .refine((value) => ["yes", "no"].includes(value), t("requiredField")),
    })
    .superRefine((value, ctx) => {
      if (
        !(typeof identityRequired === "function"
          ? identityRequired(value)
          : identityRequired)
      )
        return;
      if (!validDocumentNumber(value.identityType, value.idNumber))
        ctx.addIssue({
          code: "custom",
          path: ["idNumber"],
          message: t(
            value.identityType === "passport"
              ? "passportFormat"
              : "identityFormat",
          ),
        });
    });
}

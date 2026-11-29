import { z } from "zod";
import type { Bank } from "../../../api/payment.api";
import type { DocumentType, WorkerDocument } from "../../../types/worker";
import type { MessageKey } from "../../../i18n/messages";
import { ibanIssue } from "../../../utils/iban";
import { validReportFile } from "../personal-details/HealthReportUpload";
export type PaymentErrors = Partial<
  Record<
    | "bank_name"
    | "iban"
    | "account_holder_name"
    | "iban_certificate_document_id"
    | "expires_on",
    MessageKey
  >
>;
export function paymentFieldErrors({
  name,
  holder,
  iban,
  bank,
  type,
  certificate,
  file,
  expires,
}: {
  name: string;
  holder: string;
  iban: string;
  bank: Bank | null;
  type?: DocumentType;
  certificate?: WorkerDocument;
  file?: File;
  expires: string;
}): PaymentErrors {
  const errors: PaymentErrors = {};
  const clean = (value: string) =>
    value.trim().length > 0 &&
    value.trim().length <= 200 &&
    !/[\p{Cc}*•●]/u.test(value);
  if (!clean(name)) errors.bank_name = "bankNameInvalid";
  if ((!bank || holder) && !clean(holder))
    errors.account_holder_name = "holderInvalid";
  if (!bank || iban) {
    const issue = ibanIssue(iban);
    if (issue) errors.iban = issue;
  }
  if (!type) errors.iban_certificate_document_id = "reportTypeUnavailable";
  else if (!file && !certificate)
    errors.iban_certificate_document_id = "credentialFileRequired";
  else if (file && !validReportFile(file, type))
    errors.iban_certificate_document_id = "reportFileInvalid";
  if (
    file &&
    type?.requires_expiry &&
    (!z.iso.date().safeParse(expires).success || expires < new Date().toISOString().slice(0, 10))
  )
    errors.expires_on = "reportExpiryRequired";
  return errors;
}

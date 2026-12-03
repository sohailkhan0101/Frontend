import { z } from "zod";
import { ApiError, request } from "./client";
export const bankSchema = z.object({
  id: z.uuid(),
  bank_name: z.string(),
  iban_masked: z.string(),
  account_holder_name_masked: z.string(),
  iban_certificate_document_id: z.uuid(),
  review_status: z.enum([
    "pending_review",
    "under_review",
    "changes_requested",
    "approved",
  ]),
  is_current: z.boolean(),
  row_version: z.number().int().positive(),
});
export type Bank = z.infer<typeof bankSchema>;
export type BankInput = {
  bank_name: string;
  iban: string;
  account_holder_name: string;
  iban_certificate_document_id: string;
};
const methodSchema = z.object({
  payment_method: z.enum(["cash", "bank_transfer"]).nullable(),
  row_version: z.number().int().positive(),
});
export type PaymentPreference = z.infer<typeof methodSchema>;
export type PaymentMethod = NonNullable<PaymentPreference["payment_method"]>;

export function registrationBank(accounts: Bank[]) {
  const current = accounts.filter((account) => account.is_current);
  const candidates = current.length ? current : accounts;
  if (candidates.length > 1) throw new ApiError("bank_account_conflict", 409);
  return candidates[0] ?? null;
}

export const paymentApi = {
  method: () =>
    request({ url: "/workers/me/payment-method" }, methodSchema, "access"),
  saveMethod: (previous: PaymentPreference, choice: PaymentMethod) =>
    request(
      {
        url: "/workers/me/payment-method",
        method: previous.payment_method === null ? "POST" : "PATCH",
        data: { payment_method: choice, row_version: previous.row_version },
      },
      methodSchema,
      "access",
    ),
  get: () =>
    request(
      { url: "/workers/me/bank-accounts" },
      z.object({ bank_accounts: z.array(bankSchema) }),
      "access",
    ),
  create: (data: BankInput) =>
    request(
      { url: "/workers/me/bank-accounts", method: "POST", data },
      bankSchema,
      "access",
    ),
  update: (saved: Bank, data: Partial<BankInput>) =>
    request(
      {
        url: `/workers/me/bank-accounts/${saved.id}`,
        method: "PATCH",
        data: { ...data, row_version: saved.row_version },
      },
      bankSchema,
      "access",
    ),
};

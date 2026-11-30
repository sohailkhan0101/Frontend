import { z } from "zod";
import { request } from "./client";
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
export const paymentApi = {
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

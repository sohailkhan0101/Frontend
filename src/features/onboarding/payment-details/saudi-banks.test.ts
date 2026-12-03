import { afterEach, expect, it } from "vitest";
import { AxiosHeaders } from "axios";
import { localizedBankName, saudiBanks } from "./saudi-banks";
import { http } from "../../../api/client";
import { paymentApi, registrationBank, type Bank } from "../../../api/payment.api";
import { session } from "../../../stores/session";

const originalAdapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = originalAdapter;
  session.clear();
});

it("retains all 27 name pairs and resolves either saved language after switching locale", () => {
  expect(saudiBanks).toHaveLength(27);
  for (const bank of saudiBanks) {
    expect(Object.keys(bank).sort()).toEqual(["name_ar", "name_en"]);
    expect(localizedBankName(bank.name_en, "ar")).toBe(bank.name_ar);
    expect(localizedBankName(bank.name_ar, "en")).toBe(bank.name_en);
  }
  expect(saudiBanks.some((bank) => bank.name_en === "JPMorgan Chase Bank, N.A.")).toBe(true);
  expect(localizedBankName("", "ar")).toBe("");
  expect(localizedBankName("Legacy bank", "ar")).toBe("Legacy bank");
});

it.each(["en", "ar"] as const)("sends only the %s name string for the bank selection on create and update", async (locale) => {
  const id = "a0af8f41-c6c3-4b28-b357-a1c0bd54c317";
  const bankName = localizedBankName("Al Rajhi Bank", locale);
  const saved: Bank = {
    id, bank_name: bankName, iban_masked: "**** 1234",
    account_holder_name_masked: "T***", iban_certificate_document_id: id,
    review_status: "pending_review", is_current: true, row_version: 1,
  };
  const create = {
    bank_name: bankName, iban: "SA0380000000608010167519",
    account_holder_name: "Test", iban_certificate_document_id: id,
  };
  session.set("access", "test", 900);
  const requests: string[] = [];
  http.defaults.adapter = async (config) => {
    requests.push(config.method!);
    expect(JSON.parse(config.data)).toEqual(
      config.method === "post" ? create : { bank_name: bankName, row_version: 1 },
    );
    return { config, data: saved, status: 200, statusText: "OK", headers: new AxiosHeaders() };
  };
  await paymentApi.create(create);
  await paymentApi.update(saved, { bank_name: bankName });
  expect(requests).toEqual(["post", "patch"]);
});

it("uses the saved preference version to choose cash and then switch to transfer", async () => {
  session.set("access", "test", 900);
  let method: "cash" | "bank_transfer" | null = null;
  let version = 27;
  const verbs: string[] = [];
  http.defaults.adapter = async (config) => {
    expect(config.url).toBe("/workers/me/payment-method");
    verbs.push(config.method!);
    if (config.method !== "get") {
      const body = JSON.parse(config.data);
      expect(body.row_version).toBe(version);
      method = body.payment_method;
      version++;
    }
    return { config, data: { payment_method: method, row_version: version }, status: config.method === "post" ? 201 : 200, statusText: "OK", headers: new AxiosHeaders() };
  };
  const empty = await paymentApi.method();
  const cash = await paymentApi.saveMethod(empty, "cash");
  expect(await paymentApi.saveMethod(cash, "bank_transfer")).toEqual({payment_method: "bank_transfer", row_version: 29});
  expect(verbs).toEqual(["get", "post", "patch"]);
});

it("restores a sole pending bank draft and flags ambiguous records", () => {
  const pending = {id: "pending", is_current: false, review_status: "pending_review"} as Bank;
  expect(registrationBank([])).toBeNull();
  expect(registrationBank([pending])).toBe(pending);
  expect(() => registrationBank([pending, {...pending, id: "other"}])).toThrow("bank_account_conflict");
});

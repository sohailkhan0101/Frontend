import { loginDestination } from "../features/auth/SessionStart";
import { afterEach, expect, it } from "vitest";
import {
  AxiosError,
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from "axios";
import { http, ApiError, needsReconciliation } from "./client";
import { session } from "../stores/session";
import { paymentApi, type Bank } from "./payment.api";
import { skillsApi } from "./skills.api";
import { documentsApi } from "./documents.api";
import { onboardingApi } from "./onboarding.api";
import { loginApi } from "./login.api";
const adapter = http.defaults.adapter,
  id = "a0af8f41-c6c3-4b28-b357-a1c0bd54c317";
const reply = (config: InternalAxiosRequestConfig, data: unknown) => ({
  config,
  data,
  status: 200,
  statusText: "OK",
  headers: new AxiosHeaders(),
});
afterEach(() => {
  http.defaults.adapter = adapter;
  session.clear();
});
it("patches only changed bank fields plus the latest version, never saved masks", async () => {
  const saved: Bank = {
    id,
    bank_name: "Bank",
    iban_masked: "**** 1234",
    account_holder_name_masked: "T***",
    iban_certificate_document_id: id,
    review_status: "pending_review",
    is_current: true,
    row_version: 3,
  };
  session.set("access", "test", 900);
  http.defaults.adapter = async (config) => {
    expect(config.method).toBe("patch");
    expect(JSON.parse(config.data)).toEqual({
      bank_name: "Updated bank",
      row_version: 3,
    });
    return reply(config, {
      ...saved,
      bank_name: "Updated bank",
      row_version: 4,
    });
  };
  expect(
    (await paymentApi.update(saved, { bank_name: "Updated bank" })).row_version,
  ).toBe(4);
});
it("sends deletes with version in the query and no body", async () => {
  session.set("access", "test", 900);
  http.defaults.adapter = async (config) => {
    expect(config.method).toBe("delete");
    expect(config.params).toEqual({ row_version: 4 });
    expect(config.data).toBeUndefined();
    return reply(config, "");
  };
  await skillsApi.deleteEducation({ id, row_version: 4 } as never);
});
it("keeps metadata and multipart replacement contracts separate", async () => {
  session.set("access", "test", 900);
  let count = 0;
  const doc = {
    id,
    document_type_id: id,
    file_status: "uploaded",
    original_filename: "file.png",
    mime_type: "image/png",
    size_bytes: 1,
    uploaded_at: "2026-01-01",
    issued_on: null,
    expires_on: null,
    row_version: 3,
  };
  http.defaults.adapter = async (config) => {
    if (count++ === 0)
      expect(JSON.parse(config.data)).toEqual({
        issued_on: null,
        expires_on: "2030-01-01",
        row_version: 3,
      });
    else {
      expect(config.data).toBeInstanceOf(FormData);
      expect(config.data.get("row_version")).toBe("3");
      expect(config.headers.get("Content-Type")).not.toBe("application/json");
    }
    return reply(config, doc);
  };
  await documentsApi.update(doc, null, "2030-01-01");
  await documentsApi.replace(doc, new File(["test"], "file.png"));
});
it("submits with token and no invented consent or other body fields", async () => {
  session.set("access", "test", 900);
  http.defaults.adapter = async (config) => {
    expect(config.url).toBe("/onboarding/me/submit");
    expect(config.data).toBeUndefined();
    return reply(config, {
      session_id: id,
      worker_profile_id: id,
      status: "submitted",
      submitted_at: "2026-01-01",
      message: "Submitted",
    });
  };
  expect((await onboardingApi.submit()).status).toBe("submitted");
});
it("handles restricted login and keeps recovery confirmation fields out of API bodies", async () => {
  http.defaults.adapter = async (config) => {
    expect(config.headers.get("Authorization")).toBeUndefined();
    if (config.url === "/auth/login")
      return reply(config, {
        registration_token: "test",
        token_type: "bearer",
        expires_in: 900,
        onboarding_session_id: id,
        account_status: "pending_verification",
        email: "test@example.com",
        phone_e164: null,
        email_verified: false,
        phone_verified: false,
        verification_complete: false,
        access_type: "registration",
        next_action: "verify_contacts",
      });
    expect(JSON.parse(config.data)).toEqual({
      email: "test@example.com",
      code: "123456",
      new_password: "new-password",
    });
    return reply(config, { message: "Password reset" });
  };
  expect(
    (await loginApi.login("test@example.com", "password")).access_type,
  ).toBe("registration");
  await loginApi.reset("test@example.com", "123456", "new-password");
});

it("does not retry password changes or logout after unauthorized responses", async () => {
  session.set("access", "test", 900);
  const calls: string[] = [];
  http.defaults.adapter = async (config) => {
    calls.push(config.url!);
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
      ...reply(config, {
        error: { code: "invalid_access_token", message: "Invalid token" },
      }),
      status: 401,
    });
  };
  await expect(loginApi.changePassword("old", "new")).rejects.toMatchObject({
    status: 401,
  });
  await expect(loginApi.logout()).rejects.toMatchObject({ status: 401 });
  expect(calls).toEqual(["/auth/change-password", "/auth/logout"]);
});
it("distinguishes correctable duplicates from uncertain saves and stale versions", () => {
  expect(needsReconciliation(new ApiError("bank_details_conflict", 409))).toBe(
    false,
  );
  expect(
    needsReconciliation(new ApiError("worker_language_conflict", 409)),
  ).toBe(false);
  expect(needsReconciliation(new ApiError("stale_worker_data", 409))).toBe(
    true,
  );
  expect(needsReconciliation(new ApiError("network_error"))).toBe(true);
});

it("accepts a restricted session after phone sign-in and sends the full international number", async () => {
  http.defaults.adapter = async (config) => {
    expect(config.url).toBe("/auth/login/phone/verify");
    expect(JSON.parse(config.data)).toEqual({
      phone_e164: "+966501124578",
      code: "123456",
    });
    return reply(config, {
      registration_token: "restricted",
      expires_in: 1800,
      account_status: "pending_verification",
      email: "worker@example.test",
      phone_e164: "+966501124578",
      verification_complete: false,
      onboarding_session_id: id,
      access_type: "registration",
      next_action: "verify_contacts",
    });
  };
  const result = await loginApi.verifyPhone("+966 501124578", "123456");
  expect(await loginDestination(result)).toBe("/register");
  expect(session.get().kind).toBe("registration");
});

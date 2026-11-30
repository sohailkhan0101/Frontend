import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from "axios";
import { z } from "zod";
import { authApi } from "./auth.api";
import {
  apiError,
  http,
  parseRetryAfter,
  request,
  refreshAccess,
} from "./client";
import { session } from "../stores/session";
import {
  codeSchema,
  registerFormSchema,
  validPhone,
} from "../schemas/registration.schema";

const originalAdapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = originalAdapter;
  session.clear();
  vi.restoreAllMocks();
});
const contacts = {
  email: "test@example.com",
  phone_e164: "+966 501234567",
  email_verified: true,
  phone_verified: false,
  verification_complete: false,
  email_otp_required: false,
};
const flags = {
  email_verified: true,
  phone_verified: true,
  verification_complete: true,
  account_status: "onboarding",
};
const access = {
  access_token: "test-access",
  token_type: "bearer",
  expires_in: 900,
  session_expires_at: "2026-09-12T00:00:00Z",
  must_change_password: false,
  account_status: "onboarding",
};
function reply(config: InternalAxiosRequestConfig, data: unknown) {
  return {
    data,
    status: 200,
    statusText: "OK",
    config,
    headers: new AxiosHeaders(),
  };
}
function unauthorized(config: InternalAxiosRequestConfig) {
  return new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
    ...reply(config, {
      error: { code: "invalid_registration_token", message: "Expired" },
    }),
    status: 401,
  });
}
describe("registration request contracts", () => {
  it("saves locale separately, registers with credentials only and uses the registration token for OTP", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    http.defaults.adapter = async (config) => {
      seen.push(config);
      return reply(
        config,
        config.url === "/auth/preferred-locale"
          ? { preferred_locale: "en" }
          : config.url === "/auth/register"
            ? {
                registration_token: "restricted",
                expires_in: 1800,
                account_status: "pending_verification",
                email: "test@example.com",
                phone_e164: null,
                verification_complete: false,
                onboarding_session_id: "test-session",
              }
            : { message: "Sent", resend_after: 60 },
      );
    };
    await authApi.setPreferredLocale("en");
    const result = await authApi.register({
      email: "test@example.com",
      password: "synthetic-password",
    });
    session.set("registration", result.registration_token, result.expires_in);
    await authApi.requestEmail();
    expect(seen[0].method).toBe("patch");
    expect(JSON.parse(seen[0].data)).toEqual({ preferred_locale: "en" });
    expect(JSON.parse(seen[1].data)).toEqual({
      email: "test@example.com",
      password: "synthetic-password",
    });
    expect(seen[0].headers.get("Authorization")).toBeUndefined();
    expect(seen[1].headers.get("Authorization")).toBeUndefined();
    expect(seen[2].headers.get("Authorization")).toBe("Bearer restricted");
    expect(JSON.parse(seen[2].data)).toEqual({});
    expect(seen.every((config) => config.withCredentials)).toBe(true);
  });
  it("corrects only the requested contact, verifies phone on the phone route, and exchanges without a body", async () => {
    session.set("registration", "restricted", 1800);
    const seen: InternalAxiosRequestConfig[] = [];
    http.defaults.adapter = async (config) => {
      seen.push(config);
      return reply(
        config,
        config.url?.endsWith("exchange")
          ? access
          : config.url?.endsWith("verify")
            ? flags
            : contacts,
      );
    };
    await authApi.changeEmail("changed@example.com");
    await authApi.savePhone("+966 501234567");
    await authApi.changePhone("+91 9876543210");
    await authApi.verifyEmail("012345");
    await authApi.verifyPhone("654321");
    await authApi.exchange();
    expect(JSON.parse(seen[0].data)).toEqual({ email: "changed@example.com" });
    expect(seen[0].method).toBe("patch");
    expect(JSON.parse(seen[1].data)).toEqual({ phone_e164: "+966 501234567" });
    expect(seen[1].method).toBe("post");
    expect(JSON.parse(seen[2].data)).toEqual({ phone_e164: "+91 9876543210" });
    expect(seen[2].method).toBe("patch");
    expect(seen[3].url).toBe("/auth/otp/email/verify");
    expect(seen[4].url).toBe("/auth/otp/phone/verify");
    expect(JSON.parse(seen[4].data)).toEqual({ code: "654321" });
    expect(seen[5].data).toBeUndefined();
  });
  it("rejects missing/wrong token types before making a request", async () => {
    const adapter = vi.fn();
    http.defaults.adapter = adapter;
    await expect(authApi.requestEmail()).rejects.toMatchObject({ status: 401 });
    session.set("registration", "restricted", 1800);
    await expect(authApi.me()).rejects.toMatchObject({ status: 401 });
    expect(adapter).not.toHaveBeenCalled();
  });
  it("expires registration without refresh or retry", async () => {
    session.set("registration", "restricted", 1800);
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw unauthorized(config);
    });
    http.defaults.adapter = adapter;
    await expect(authApi.requestEmail()).rejects.toMatchObject({ status: 401 });
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(session.get().kind).toBe("anonymous");
  });
  it("does not retry an ambiguous registration mutation", async () => {
    const adapter = vi.fn(async () => {
      throw new AxiosError("timeout", "ECONNABORTED");
    });
    http.defaults.adapter = adapter;
    await expect(
      authApi.register({
        email: "test@example.com",
        password: "synthetic-password",
      }),
    ).rejects.toMatchObject({ code: "network_error" });
    expect(adapter).toHaveBeenCalledTimes(1);
  });
  it("rejects malformed success responses", async () => {
    session.set("registration", "restricted", 1800);
    http.defaults.adapter = async (config) => reply(config, { success: true });
    await expect(authApi.verifyEmail("123456")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});
describe("bounded access refresh", () => {
  it("shares refresh between concurrent 401s and sends no bearer/body to refresh", async () => {
    session.set("access", "old-access", 900);
    let refreshes = 0;
    http.defaults.adapter = async (config) => {
      if (config.url === "/auth/refresh") {
        refreshes++;
        expect(config.headers.get("Authorization")).toBeUndefined();
        expect(config.data).toBeUndefined();
        await new Promise((resolve) => setTimeout(resolve, 10));
        return reply(config, access);
      }
      if (config.headers.get("Authorization") === "Bearer old-access")
        throw unauthorized(config);
      return reply(config, { ok: true });
    };
    const read = () =>
      request(
        { url: "/test-access-read" },
        z.object({ ok: z.boolean() }),
        "access",
      );
    expect(await Promise.all([read(), read()])).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect(refreshes).toBe(1);
  });
  it("stops after a second access 401", async () => {
    session.set("access", "old-access", 900);
    let requests = 0;
    http.defaults.adapter = async (config) => {
      requests++;
      if (config.url === "/auth/refresh") return reply(config, access);
      throw unauthorized(config);
    };
    await expect(
      request({ url: "/test-access-read" }, z.unknown(), "access"),
    ).rejects.toMatchObject({ status: 401 });
    expect(requests).toBe(3);
    expect(session.get().kind).toBe("anonymous");
  });
});
describe("strict input and error handling", () => {
  it("validates email and current password limits without trimming passwords", () => {
    expect(
      registerFormSchema.safeParse({ email: "bad", password: "short" }).success,
    ).toBe(false);
    expect(
      registerFormSchema.safeParse({
        email: "test@example.com",
        password: "        ",
      }).success,
    ).toBe(false);
    expect(
      registerFormSchema.safeParse({
        email: "test@example.com",
        password: "a".repeat(129),
      }).success,
    ).toBe(false);
    expect(
      registerFormSchema.parse({
        email: " TEST@example.com ",
        password: " passphrase ",
      }),
    ).toEqual({ email: "test@example.com", password: " passphrase " });
  });
  it("validates phone numbering patterns and preserves the one-space representation", () => {
    expect(validPhone("+966 501234567", "SA")).toBe("+966 501234567");
    expect(() => validPhone("+966 991234567", "SA")).toThrow();
    expect(() => validPhone("", "SA")).toThrow();
  });
  it("validates OTP shape but never approves a code locally", () => {
    expect(codeSchema.safeParse("12").success).toBe(false);
    expect(codeSchema.safeParse("abcdef").success).toBe(false);
    expect(codeSchema.safeParse("000001").success).toBe(true);
  });
  it("reads numeric/date retry timing and maps field errors without retaining request secrets", () => {
    expect(parseRetryAfter("120")).toBe(120);
    expect(
      parseRetryAfter(new Date(Date.now() + 90000).toUTCString()),
    ).toBeGreaterThanOrEqual(89);
    const config = {
      headers: new AxiosHeaders(),
      data: { password: "never retain" },
    } as InternalAxiosRequestConfig;
    const failure = apiError(
      new AxiosError("bad", "ERR_BAD_REQUEST", config, undefined, {
        ...reply(config, {
          error: {
            code: "validation_error",
            message: "Invalid",
            details: [{ loc: ["body", "email"], msg: "Invalid email" }],
            request_id: "support-id",
          },
        }),
        status: 422,
      }),
    );
    expect(failure.fields).toEqual({ email: "Invalid email" });
    expect(failure.requestId).toBe("support-id");
    expect(JSON.stringify(failure)).not.toContain("never retain");
  });
});


it("updates the new account locale before dispatching codes with a registration bearer", async () => {
  session.set("registration", "pending", 600);
  const calls: unknown[] = [];
  http.defaults.adapter = async (config) => {
    calls.push([
      config.method,
      config.url,
      config.headers.get("Authorization"),
      config.data,
    ]);
    return reply(
      config,
      config.method === "patch"
        ? { preferred_locale: "en" }
        : { message: "sent", resend_after: 45 },
    );
  };
  await authApi.setPreferredLocale("en");
  await authApi.requestPhone();
  expect(calls).toEqual([
    [
      "patch",
      "/auth/preferred-locale",
      "Bearer pending",
      JSON.stringify({ preferred_locale: "en" }),
    ],
    ["post", "/auth/otp/phone/request", "Bearer pending", undefined],
  ]);
});
it("preserves the access session on a transient refresh failure", async () => {
  session.set("access", "current", 60);
  http.defaults.adapter = async () => {
    throw new AxiosError("Network Error", "ERR_NETWORK");
  };
  await expect(refreshAccess()).rejects.toMatchObject({ status: 0 });
  expect(session.get()).toMatchObject({ kind: "access", token: "current" });
});

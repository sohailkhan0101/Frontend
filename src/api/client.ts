import { guestPreview } from "../app/guestPreview";
import axios, { type AxiosRequestConfig } from "axios";
import { z } from "zod";
import { session } from "../stores/session";
import { accessSchema } from "../types/auth";

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    request_id: z.string().nullable().optional(),
    details: z
      .array(
        z.object({
          loc: z
            .array(z.union([z.string(), z.number()]))
            .nullable()
            .optional(),
          msg: z.string(),
        }),
      )
      .optional(),
  }),
});
export class ApiError extends Error {
  constructor(
    public code: string,
    public status = 0,
    public retryAfter = 0,
    public fields: Record<string, string> = {},
    public requestId?: string,
    public safeMessage?: string,
  ) {
    super(code);
  }
}
export function needsReconciliation(error: ApiError) {
  return (
    !error.status ||
    error.status >= 500 ||
    (error.status === 409 &&
      ![
        "worker_language_conflict",
        "bank_details_conflict",
        "document_limit_reached",
      ].includes(error.code))
  );
}
export function parseRetryAfter(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return 0;
  const seconds = Number(value);
  return Math.max(
    0,
    Number.isFinite(seconds)
      ? seconds
      : Math.ceil((Date.parse(String(value)) - Date.now()) / 1000) || 0,
  );
}
export function apiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!axios.isAxiosError(error)) return new ApiError("unexpected_error");
  const status = error.response?.status || 0;
  const parsed = errorSchema.safeParse(error.response?.data);
  const body = parsed.success ? parsed.data.error : undefined;
  const fields: Record<string, string> = {};
  for (const detail of body?.details || []) {
    if (detail.loc?.[0] === "body" && typeof detail.loc[1] === "string")
      fields[detail.loc[1]] = detail.msg;
  }
  return new ApiError(
    body?.code || (status ? "server_error" : "network_error"),
    status,
    parseRetryAfter(error.response?.headers["retry-after"]),
    fields,
    body?.request_id || undefined,
    status < 500 ? body?.message : undefined,
  );
}
const baseURL = import.meta.env.VITE_API_BASE_URL as string | undefined;
export const http = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 20000,
});
export type AuthPolicy = "public" | "registration" | "access";
function requireConfig() {
  if (!baseURL) throw new ApiError("api_not_configured");
}
let refreshing: Promise<void> | undefined;
export function refreshAccess() {
  if (guestPreview) return Promise.reject(new ApiError("preview_session", 401));
  if (refreshing) return refreshing;
  const before = session.get();
  refreshing = (async () => {
    requireConfig();
    try {
      const response = await http.post("/auth/refresh");
      const parsed = accessSchema.safeParse(response.data);
      if (!parsed.success) throw new ApiError("invalid_response");
      if (session.get() !== before) throw new ApiError("session_changed");
      session.set(
        "access",
        parsed.data.access_token,
        parsed.data.expires_in,
        true,
      );
    } catch (error) {
      const failure = apiError(error);
      if (
        failure.status === 401 &&
        session.get() === before &&
        before.kind === "access"
      )
        session.clear();
      throw failure;
    }
  })().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}
export async function request<T>(
  config: AxiosRequestConfig,
  schema: z.ZodType<T>,
  policy: AuthPolicy,
  refreshOnUnauthorized = true,
): Promise<T> {
  if (guestPreview) {
    const { previewResponse } = await import("../development/previewResponses");
    return schema.parse(await previewResponse(config));
  }
  requireConfig();
  let before = session.get();
  const generation = session.generation();
  if (policy !== "public" && before.kind !== policy)
    throw new ApiError("session_expired", 401);
  if (
    policy === "access" &&
    before.kind === "access" &&
    before.expiresAt <= Date.now()
  ) {
    await refreshAccess();
    before = session.get();
  }
  if (
    policy === "registration" &&
    before.kind === "registration" &&
    before.expiresAt <= Date.now()
  ) {
    session.clear();
    throw new ApiError("session_expired", 401);
  }
  const execute = async () => {
    const active = session.get();
    if (policy !== "public" && active.kind !== policy)
      throw new ApiError("session_expired", 401);
    const result = await http.request({
      ...config,
      headers: {
        ...(config.data !== undefined && !(config.data instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...(policy !== "public" && active.kind !== "anonymous"
          ? { Authorization: `Bearer ${active.token}` }
          : {}),
      },
    });
    if (session.get() !== active) throw new ApiError("session_changed");
    const parsed = schema.safeParse(result.data);
    if (!parsed.success) throw new ApiError("invalid_response");
    return parsed.data;
  };
  try {
    return await execute();
  } catch (error) {
    const problem = apiError(error);
    if (
      (problem.status === 403 ||
        (problem.status === 401 && !refreshOnUnauthorized)) &&
      policy === "access" &&
      config.url !== "/auth/me" &&
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/admin") &&
      session.get() === before
    )
      window.dispatchEvent(new Event("admin-access-changed"));
    if (
      problem.status === 401 &&
      policy === "registration" &&
      session.get() === before
    )
      session.clear();
    if (problem.status !== 401 || policy !== "access" || !refreshOnUnauthorized)
      throw problem;
    // One shared refresh, and at most one retry. Mutations have no network retries.
    if (session.get() === before) await refreshAccess();
    else if (
      session.generation() !== generation ||
      session.get().kind !== "access"
    )
      throw problem;
    const retrySession = session.get();
    try {
      return await execute();
    } catch (retryError) {
      const final = apiError(retryError);
      if (final.status === 401 && session.get() === retrySession)
        session.clear();
      throw final;
    }
  }
}

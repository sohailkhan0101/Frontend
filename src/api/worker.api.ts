import { ApiError, request } from "./client";
import {
  workerSchema,
  editableIdentitySchema,
  healthSchema,
  type PersonalPayload,
  type IdentityPayload,
  type HealthPayload,
} from "../types/worker";

async function optional<T>(
  read: Promise<T>,
  missingCode: string,
): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === missingCode
    )
      return null;
    throw error;
  }
}
export const workerApi = {
  get: () =>
    optional(
      request({ url: "/workers/me" }, workerSchema, "access"),
      "worker_not_found",
    ),
  identity: () =>
    optional(
      request(
        { url: "/workers/me/identity-document" },
        editableIdentitySchema,
        "access",
      ),
      "identity_document_not_found",
    ),
  health: () =>
    optional(
      request(
        { url: "/workers/me/health-declaration" },
        healthSchema,
        "access",
      ),
      "health_declaration_not_found",
    ),
  save: (data: PersonalPayload, rowVersion?: number) =>
    request(
      {
        method: rowVersion ? "PATCH" : "POST",
        url: "/workers/me",
        data: { ...data, ...(rowVersion ? { row_version: rowVersion } : {}) },
      },
      workerSchema,
      "access",
    ),
  saveIdentity: (data: IdentityPayload, rowVersion?: number) =>
    request(
      {
        method: rowVersion ? "PATCH" : "POST",
        url: "/workers/me/identity-document",
        data: { ...data, ...(rowVersion ? { row_version: rowVersion } : {}) },
      },
      editableIdentitySchema,
      "access",
    ),
  saveHealth: (data: HealthPayload, rowVersion?: number) =>
    request(
      {
        method: rowVersion ? "PATCH" : "POST",
        url: "/workers/me/health-declaration",
        data: { ...data, ...(rowVersion ? { row_version: rowVersion } : {}) },
      },
      healthSchema,
      "access",
    ),
};

import { z } from "zod";
import { request } from "./client";
import { documentSchema, documentTypeSchema } from "../types/worker";
import type { WorkerDocument } from "../types/worker";
import { noContent } from "./skills.api";
const availableType = documentTypeSchema.extend({
  is_active: z.boolean().optional(),
  is_deleted: z.boolean().optional(),
});
const typeList = z.array(availableType);
const catalogue = z
  .union([z.object({ document_types: typeList }), typeList])
  .transform((response) => ({
    document_types: (Array.isArray(response)
      ? response
      : response.document_types
    ).filter((type) => type.is_active !== false && type.is_deleted !== true),
  }));

function loadTypes(search?: string, signal?: AbortSignal) {
  return request(
    {
      url: "/documents/types",
      params: search ? { search } : undefined,
      signal,
    },
    catalogue,
    "access",
  );
}
export const documentsApi = {
  types: () => loadTypes(),
  searchTypes: (search: string, signal?: AbortSignal) =>
    loadTypes(search, signal),
  list: () =>
    request(
      { url: "/workers/me/documents" },
      z.object({ documents: z.array(documentSchema) }),
      "access",
    ),
  upload: (
    typeId: string,
    file: File,
    expiresOn?: string,
    issuedOn?: string,
  ) => {
    const data = new FormData();
    data.append("document_type_id", typeId);
    data.append("file", file);
    if (expiresOn) data.append("expires_on", expiresOn);
    if (issuedOn) data.append("issued_on", issuedOn);
    return request(
      { method: "POST", url: "/workers/me/documents", data },
      documentSchema,
      "access",
    );
  },
  get: (id: string) =>
    request({ url: `/workers/me/documents/${id}` }, documentSchema, "access"),
  update: (
    saved: WorkerDocument,
    issued: string | null,
    expires: string | null,
  ) =>
    request(
      {
        url: `/workers/me/documents/${saved.id}`,
        method: "PATCH",
        data: {
          row_version: saved.row_version,
          issued_on: issued,
          expires_on: expires,
        },
      },
      documentSchema,
      "access",
    ),
  replace: (saved: WorkerDocument, file: File) => {
    const data = new FormData();
    data.append("row_version", String(saved.row_version));
    data.append("file", file);
    return request(
      { url: `/workers/me/documents/${saved.id}/file`, method: "PATCH", data },
      documentSchema,
      "access",
    );
  },
  remove: (saved: WorkerDocument) =>
    request(
      {
        url: `/workers/me/documents/${saved.id}`,
        method: "DELETE",
        params: { row_version: saved.row_version },
      },
      noContent,
      "access",
    ),
  download: (id: string) =>
    request(
      {
        url: `/workers/me/documents/${id}/download`,
        responseType: "blob",
        transformResponse: (blob, headers) => ({
          blob,
          disposition: headers["content-disposition"],
        }),
      },
      z.object({
        blob: z.instanceof(Blob),
        disposition: z.string().optional(),
      }),
      "access",
    ),
};

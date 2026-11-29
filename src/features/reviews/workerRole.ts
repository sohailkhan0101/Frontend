import { z } from "zod";
import { request } from "../../api/client";
import { blueprintSchema } from "../admin/forms/model";
const answer = z.union([
  z.string(),
  z.boolean(),
  z.number(),
  z.string().array(),
  z.null(),
]);
const form = z.object({
  response_id: z.string(),
  row_version: z.number(),
  is_required: z.boolean(),
  blueprint: blueprintSchema,
  answers: z.record(z.string(), answer),
  files: z.record(z.string(), z.unknown()),
});
export type WorkerForm = z.infer<typeof form>;
const file = z.object({
  id: z.string(),
  original_filename: z.string(),
  mime_type: z.string(),
  size_bytes: z.number(),
});
const base = (role: string) =>
  "/workers/me/forms/role/" + encodeURIComponent(role);
export const roleWorkflow = {
  stage: (role: string, experience?: number) =>
    request(
      {
        url: "/workers/me/roles/drafts",
        method: "POST",
        data: { taxonomy_role_id: role, experience_years: experience },
      },
      z.unknown(),
      "access",
      false,
    ),
  open: (role: string) =>
    request(
      { url: base(role) + "/open", method: "POST" },
      form.array(),
      "access",
      false,
    ),
  save: (role: string, f: WorkerForm, answers: WorkerForm["answers"]) =>
    request(
      {
        url: base(role) + "/" + encodeURIComponent(f.response_id),
        method: "PATCH",
        data: { row_version: f.row_version, answers },
      },
      form,
      "access",
      false,
    ),
  options: () =>
    request(
      { url: "/workers/me/forms/file-options" },
      z.object({
        documents: file.array(),
        upload: z
          .object({
            allowed_mime_types: z.string().array(),
            max_size_bytes: z.number(),
          })
          .nullable(),
      }),
      "access",
    ),
  upload: (role: string, f: WorkerForm, key: string, file: File) => {
    const data = new FormData();
    data.set("file", file);
    data.set("row_version", String(f.row_version));
    return request(
      {
        url:
          base(role) +
          "/" +
          encodeURIComponent(f.response_id) +
          "/questions/" +
          encodeURIComponent(key) +
          "/files",
        method: "POST",
        data,
      },
      form,
      "access",
      false,
    );
  },
  download: (response: string, file: string) =>
    request(
      {
        url:
          "/workers/me/form-responses/" +
          encodeURIComponent(response) +
          "/files/" +
          encodeURIComponent(file),
        responseType: "blob",
      },
      z.instanceof(Blob),
      "access",
    ),
  submit: (
    role: string,
    experience?: number,
    revision?: { id: string; row_version: number },
  ) =>
    request(
      {
        url: revision
          ? "/workers/me/reviews/" +
            encodeURIComponent(revision.id) +
            "/resubmit-role"
          : "/workers/me/additional-roles",
        method: "POST",
        data: {
          taxonomy_role_id: role,
          experience_years: experience,
          ...(revision ? { row_version: revision.row_version } : {}),
        },
      },
      z.object({ id: z.string() }),
      "access",
      false,
    ),
};

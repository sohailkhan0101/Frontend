import { z } from "zod";
import { request } from "../../api/client";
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

import { blueprintSchema } from "../admin/forms/model";

const file = z.object({ original_filename: z.string() });
export const responseSchema = z.object({
  response_id: z.string(),
  version_number: z.number().optional(),
  eligibility_feedback: z
    .array(
      z.object({
        group: z.string(),
        is_strict: z.boolean(),
        failure_message_en: z.string(),
        failure_message_ar: z.string(),
      }),
    )
    .optional(),
  is_required: z.boolean().optional(),
  row_version: z.number(),
  blueprint: blueprintSchema,
  answers: z.record(
    z.string(),
    z.union([
      z.string(),
      z.number(),
      z.boolean(),
      z.array(z.string()),
      z.null(),
    ]),
  ),
  files: z.record(z.string(), file),
});
export type RoleResponse = z.infer<typeof responseSchema>;
function formWorkflow(scope: "role" | "job") {
  const base = (target: string) =>
    "/workers/me/forms/" + scope + "/" + encodeURIComponent(target);
  return {
    open: (role: string) =>
      request(
        { url: base(role) + "/open", method: "POST" },
        responseSchema.array(),
        "access",
        false,
      ),
    save: (role: string, r: RoleResponse, answers: RoleResponse["answers"]) =>
      request(
        {
          url: base(role) + "/" + encodeURIComponent(r.response_id),
          method: "PATCH",
          data: { row_version: r.row_version, answers },
        },
        responseSchema,
        "access",
        false,
      ),
    options: () =>
      request(
        { url: "/workers/me/forms/file-options" },
        z.object({
          documents: z.array(file.extend({ id: z.string() })),
          upload: z
            .object({
              max_size_bytes: z.number(),
              allowed_mime_types: z.array(z.string()),
            })
            .nullish(),
        }),
        "access",
      ),
    upload: (role: string, r: RoleResponse, question: string, file: File) => {
      const data = new FormData();
      data.append("row_version", String(r.row_version));
      data.append("file", file);
      return request(
        {
          url:
            base(role) +
            "/" +
            encodeURIComponent(r.response_id) +
            "/questions/" +
            encodeURIComponent(question) +
            "/files",
          method: "POST",
          data,
        },
        responseSchema,
        "access",
        false,
      );
    },
  };
}
export const questionnaires = formWorkflow("role");
export const jobQuestions = formWorkflow("job");

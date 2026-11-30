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

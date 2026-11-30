import { useQuery } from "@tanstack/react-query";
import { authApi } from "../../../api/auth.api";
import { guestPreview } from "../../../app/guestPreview";
import { session, useSession } from "../../../stores/session";

export function useFormsAccess() {
  const current = useSession();
  const preview = guestPreview && current.kind === "anonymous";
  const access = useQuery({
    queryKey: ["forms-permissions", session.generation()],
    queryFn: () => authApi.me(),
    enabled: current.kind === "access",
  });
  return {
    loading: current.kind === "access" && access.isPending,
    error: access.isError,
    manage: preview || access.data?.permissions.includes("form.manage"),
    publish: preview || access.data?.permissions.includes("form.publish"),
  };
}

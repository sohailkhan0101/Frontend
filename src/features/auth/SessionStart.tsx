import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { staffRole } from "../../api/admin-staff.api";
import { authApi } from "../../api/auth.api";
import { RegistrationError } from "./RegistrationError";
import { apiError, ApiError, refreshAccess } from "../../api/client";
import { session } from "../../stores/session";
import { progressDestination } from "../onboarding/routing";
import { usePreferences } from "../../stores/preferences";
import { consumePendingNext, getSafeNext } from "../../lib/safeNext";
import type { loginApi } from "../../api/login.api";

export async function loginDestination(
  value: Awaited<ReturnType<typeof loginApi.login>>,
) {
  if (value.access_type === "registration") {
    session.set("registration", value.registration_token, value.expires_in);
    return "/register";
  }
  session.set("access", value.access_token, value.expires_in);
  if (value.must_change_password || value.next_action === "change_password")
    return "/change-password";
  const path = await accountDestination();
  if (
    path.startsWith("/onboarding/") &&
    /^(?:\/reviews\/|\/(?:applications|invitations|assignments|notifications|my-policies|policy-history|privacy-requests)(?:\/|$))/.test(
      getSafeNext("") || "",
    )
  )
    return consumePendingNext() ?? path;
  const next = getSafeNext("");
  if (next?.startsWith("/admin/")) {
    consumePendingNext();
    return path === "/admin" ? next : path;
  }
  return path === "/profile" ? (consumePendingNext() ?? path) : path;
}

export async function accountDestination(
  identity?: Awaited<ReturnType<typeof authApi.me>>,
) {
  const state = session.get();
  if (state.kind === "registration") return "/register";
  if (state.kind === "anonymous") await refreshAccess();
  const me = identity ?? (await authApi.me());
  if (me.must_change_password) return "/change-password";
  if (me.roles.some((role) => staffRole.safeParse(role).success))
    return "/admin";
  const path = progressDestination(await authApi.progress("access"));
  if (path !== "/start") return path;
  const updated = progressDestination(await authApi.progress("access"));
  if (updated === "/start") throw new ApiError("unknown_onboarding_step");
  return updated;
}
export function SessionStart() {
  const navigate = useNavigate(),
    { t } = usePreferences();
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setError(null);
    let active = true;
    void accountDestination()
      .then((path) => {
        if (active) {
          const next = path === "/profile" ? consumePendingNext() : null;
          navigate(next && !next.startsWith("/admin/") ? next : path, {
            replace: true,
          });
        }
      })
      .catch((problem) => {
        if (!active) return;
        const failure = apiError(problem);
        if (failure.status === 401) navigate("/login", { replace: true });
        else setError(failure);
      });
    return () => {
      active = false;
    };
  }, [navigate, attempt]);
  if (error)
    return (
      <>
        <RegistrationError error={error} />
        <button onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</button>
      </>
    );
  return <p role="status">{t("working")}</p>;
}

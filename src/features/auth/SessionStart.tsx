import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { staffRole } from "../../api/admin-staff.api";
import { authApi } from "../../api/auth.api";
import { refreshAccess } from "../../api/client";
import { session } from "../../stores/session";
import { progressDestination } from "../onboarding/routing";
import { usePreferences } from "../../stores/preferences";
export async function accountDestination() {
  const state = session.get();
  if (state.kind === "registration") return "/register";
  if (state.kind === "anonymous") await refreshAccess();
  const me = await authApi.me();
  if (me.must_change_password) return "/change-password";
  if (me.roles.some(role => staffRole.safeParse(role).success)) return "/admin";
  return progressDestination(await authApi.progress("access"));
}
export function SessionStart() {
  const navigate = useNavigate(),
    { t } = usePreferences();
  useEffect(() => {
    let active = true;
    void accountDestination()
      .then((path) => {
        if (active) navigate(path, { replace: true });
      })
      .catch(() => {
        if (active) navigate("/login", { replace: true });
      });
    return () => {
      active = false;
    };
  }, [navigate]);
  return <p role="status">{t("working")}</p>;
}

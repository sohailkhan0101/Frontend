import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { refreshAccess } from "../../api/client";
import { usePreferences } from "../../stores/preferences";
import { session, useSession } from "../../stores/session";
import { accountDestination } from "../auth/SessionStart";
import { AdminPanel } from "./AdminPanel";

export function AdminRoute() {
  const auth = useSession();
  const { t } = usePreferences();
  const [decision, setDecision] = useState<{
    session: typeof auth;
    path: string;
  }>();

  useEffect(() => {
    let active = true;
    async function check() {
      // A successful refresh changes the session and triggers a fresh access check.
      if (auth.kind === "anonymous") {
        await refreshAccess();
        return;
      }
      const path = await accountDestination();
      if (active && session.get() === auth)
        setDecision({ session: auth, path });
    }
    void check().catch(() => {
      if (active && session.get() === auth)
        setDecision({ session: auth, path: "/login" });
    });
    return () => {
      active = false;
    };
  }, [auth]);

  if (decision?.session !== auth) return <p role="status">{t("working")}</p>;
  if (decision.path !== "/admin")
    return <Navigate to={decision.path} replace />;
  return <AdminPanel />;
}

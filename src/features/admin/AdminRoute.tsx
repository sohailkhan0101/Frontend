import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { RegistrationError } from "../auth/RegistrationError";
import { apiError, type ApiError, refreshAccess } from "../../api/client";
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

  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setError(null);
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
    void check().catch((problem) => {
      if (!active || session.get() !== auth) return;
      const failure = apiError(problem);
      if (failure.status === 401)
        setDecision({ session: auth, path: "/login" });
      else setError(failure);
    });
    return () => {
      active = false;
    };
  }, [auth, attempt]);
  if (error)
    return (
      <>
        <RegistrationError error={error} />
        <button onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</button>
      </>
    );

  if (decision?.session !== auth) return <p role="status">{t("working")}</p>;
  if (decision.path !== "/admin")
    return <Navigate to={decision.path} replace />;
  return <AdminPanel />;
}

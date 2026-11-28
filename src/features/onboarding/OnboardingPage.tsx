import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth.api";
import { ApiError, apiError, refreshAccess } from "../../api/client";
import { session, useSession } from "../../stores/session";
import { usePreferences } from "../../stores/preferences";
import { AccountShell } from "../../layouts/Header";
import { LiveProfileNavigation } from "../../layouts/LiveProfileNavigation";
import { Button } from "../../components/ui/primitives";
import { RegistrationError } from "../auth/RegistrationError";
import { RegistrationStepper } from "../../components/common/RegistrationStepper";
import type { Progress } from "../../types/auth";
import { pagePaths, progressDestination } from "./routing";
import { completedPages } from "./onboarding-progress";
export function OnboardingPage({
  stepIndex,
  children,
  view,
}: {
  stepIndex: 0 | 1 | 2 | 3;
  view?: "status" | "profile" | "confirmation";
  children: ReactNode;
}) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const activeSession = useSession();
  const [owner, setOwner] = useState<string>();
  const [progress, setProgress] = useState<Progress>();
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    setLoading(true);
    setError(null);
    setOwner(undefined);
    setProgress(undefined);
    void (async () => {
      if (session.get().kind === "anonymous") await refreshAccess();
      if (session.get().kind !== "access")
        throw new ApiError("verification_required", 403);
      const me = await authApi.me();
      if (me.must_change_password) {
        if (!disposed) navigate("/change-password", { replace: true });
        return;
      }
      const progress = await authApi.progress("access");
      if (!progress.verification_complete) {
        if (!disposed) navigate("/register", { replace: true });
        return;
      }
      if (progress.status !== "in_progress" && !view) {
        if (!disposed) navigate("/status", { replace: true });
        return;
      }
      if (
        !view &&
        completedPages(progress)
          .slice(0, stepIndex)
          .some((done) => !done)
      ) {
        if (!disposed)
          navigate(progressDestination(progress), { replace: true });
        return;
      }
      if (!disposed) {
        setOwner(me.id);
        setProgress(progress);
      }
    })()
      .catch((problem) => {
        if (!disposed) setError(apiError(problem));
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [attempt, stepIndex, navigate, view]);
  const steps = ["about", "workSkills", "payment", "review"] as const;
  const completed = completedPages(progress);
  const profileView =
    view === "profile" || view === "status" ? view : undefined;

  return (
    <AccountShell
      fullWidth
      registration={!view}
      profile={!!profileView}
      sidebar={
        profileView ? (
          <LiveProfileNavigation current={profileView} />
        ) : undefined
      }
      contentHeader={
        profileView ? (
          <div className="mobile-profile-navigation">
            <LiveProfileNavigation current={profileView} compact />
          </div>
        ) : view ? undefined : (
          <RegistrationStepper
            steps={steps.map((step, index) => ({
              id: step,
              label: t(step),
              passed: completed[index],
            }))}
            currentStepIndex={stepIndex}
            onStepClick={(index) => {
              if (
                !view &&
                (completed.slice(0, index).every(Boolean) || index <= stepIndex)
              ) {
                navigate(pagePaths[index]);
              }
            }}
          />
        )
      }
    >
      {loading ? (
        <p role="status">{t("working")}</p>
      ) : error || !owner || activeSession.kind !== "access" ? (
        <div className="form-stack">
          <RegistrationError
            error={error || new ApiError("session_expired", 401)}
          />
          <Button onClick={() => setAttempt((value) => value + 1)}>
            {t("retry")}
          </Button>
          <Button variant="secondary" onClick={() => navigate("/login")}>
            {t("backToAccount")}
          </Button>
        </div>
      ) : (
        <div key={owner}>{children}</div>
      )}
    </AccountShell>
  );
}

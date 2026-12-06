import { missingRequiredAnswer } from "./questionnaire/requiredAnswer";
import { loadPrimaryQuestions } from "./questionnaire/loadPrimaryQuestions";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth.api";
import { ApiError, apiError, refreshAccess } from "../../api/client";
import { session, useSession } from "../../stores/session";
import { usePreferences } from "../../stores/preferences";
import { AccountShell } from "../../layouts/Header";
import { Button } from "../../components/ui/primitives";
import { RegistrationError } from "../auth/RegistrationError";
import { RegistrationStepper } from "../../components/common/RegistrationStepper";
import type { Progress } from "../../types/auth";
import { pagePaths, progressDestination } from "./routing";
import { DraftOwner, activateDraftOwner } from "./stepDraft";
import { completedPages } from "./onboarding-progress";
export function OnboardingPage({
  stepIndex,
  children,
  questionnaire = false,
  view,
}: {
  stepIndex: 0 | 1 | 2 | 3;
  view?: "profile" | "confirmation";
  children: ReactNode;
  questionnaire?: boolean;
}) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const activeSession = useSession();
  const [hasQuestions, setHasQuestions] = useState(false);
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
        if (!disposed) navigate("/profile", { replace: true });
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
      if (!view && stepIndex >= 2 && !disposed) {
        const { forms } = await loadPrimaryQuestions();
        if (disposed) return;
        if (forms.some((form) => missingRequiredAnswer(form))) {
          navigate(
            "/onboarding/questionnaire" +
              (stepIndex === 3 ? "?return=review" : ""),
            { replace: true },
          );
          return;
        }
        setHasQuestions(forms.length > 0);
      }
      if (!disposed) {
        const scope = me.id + ":" + me.session_id;
        activateDraftOwner(scope, me.session_expires_at);
        setOwner(scope);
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
  const completed = completedPages(progress);
  const showQuestions = questionnaire || (stepIndex >= 2 && hasQuestions);
  const steps: { id: string; label: string; passed: boolean; path: string }[] =
    (["about", "workSkills", "payment", "review"] as const).map((id, i) => ({
      id: String(id),
      label: t(id),
      passed: completed[i],
      path: pagePaths[i],
    }));
  if (showQuestions)
    steps.splice(2, 0, {
      id: "questionnaire",
      label: t("roleQuestionnaire"),
      passed: stepIndex >= 2,
      path: "/onboarding/questionnaire",
    });
  const current = questionnaire
    ? 2
    : stepIndex + (showQuestions && stepIndex >= 2 ? 1 : 0);
  return (
    <AccountShell
      fullWidth
      registration={!view}
      profile={view === "profile"}
      contentHeader={
        view ? undefined : (
          <RegistrationStepper
            steps={steps}
            currentStepIndex={current}
            onStepClick={(index) => navigate(steps[index].path)}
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
        <DraftOwner.Provider value={owner}>
          <div key={owner}>{children}</div>
        </DraftOwner.Provider>
      )}
    </AccountShell>
  );
}

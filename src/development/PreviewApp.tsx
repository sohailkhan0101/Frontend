import { PreviewQuestionnaire } from "./PreviewQuestionnaire";
import { PageMenu } from "./PageMenu";
import { legacyScreens } from "./screens";
import { guestPreview } from "../app/guestPreview";
import { MyProfile } from "../features/profile/MyProfile";
import { useEffect } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Inbox } from "lucide-react";
import { PreviewProvider, usePreview } from "./PreviewContext";
import { usePreviewNavigation } from "./usePreviewNavigation";
import { OnboardingShell } from "../layouts/OnboardingShell";
import { AuthScreen } from "../features/auth/AuthScreen";
import { VerificationScreen } from "../features/verification/VerificationScreen";
import { PersonalDetails } from "../features/onboarding/personal-details/PersonalDetails";
import { WorkRole } from "../features/onboarding/work-role/WorkRole";
import { PaymentDetails } from "../features/onboarding/payment-details/PaymentDetails";
import { Review } from "../features/onboarding/review/Review";
import { StateGallery } from "./StateGallery";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Skeleton,
} from "../components/ui/primitives";
import { usePreferences } from "../stores/preferences";
import { SplashScreen } from "../features/splash/SplashScreen";
import { PublicShell } from "../layouts/PublicShell";
import { JobsPage } from "../features/jobs/JobsPage";
import { PublicJobDetail } from "../features/jobs/PublicJobDetail";
import { sampleOpportunity } from "./fixtures/opportunity";
import { ApplyGateDialog } from "../features/jobs/ApplyGateDialog";
import { JobsStatePreview } from "./JobsStatePreview";
import { SAMPLE_JOBS } from "./fixtures/jobs";
function Screen() {
  const nav = usePreviewNavigation();
  const p = usePreview();
  const { t } = usePreferences();
  const id = nav.current.id;
  const auth = [
    "language",
    "signup",
    "login",
    "phone-login",
    "forgot-password",
    "reset-password",
  ].includes(id);
  const verification = id === "phone-otp";
  const content = auth ? (
    <AuthScreen key={id} />
  ) : verification ? (
    <VerificationScreen key={id} />
  ) : id === "personal" ? (
    <PersonalDetails />
  ) : id === "work" ? (
    <WorkRole />
  ) : id === "questionnaire" ? <PreviewQuestionnaire/> : id === "payment" ? (
    <PaymentDetails />
  ) : id === "profile" ? (
    <MyProfile />
  ) : id === "review" ? (
    <Review />
  ) : id === "confirmation" ? (
    <MyProfile confirmation />
  ) : (
    <StateGallery />
  );
  return (
    <OnboardingShell auth={auth || verification}>
      {nav.index < 0 ? (
        <Navigate to={guestPreview ? "/personal" : "/signup"} replace />
      ) : (
        <>
          {p.state === "error" && (
            <Alert tone="error">
              {t("errorBody")}{" "}
              <button
                className="text-link"
                onClick={() => p.setState("defaultState")}
              >
                {t("retry")}
              </button>
            </Alert>
          )}
          {p.state === "success" && (
            <Alert tone="success">
              {t("successBody")} <small>{t("previewBody")}</small>
            </Alert>
          )}
          {p.state === "conflict" && (
            <Alert tone="warning">
              {t("conflictBody")}{" "}
              <button
                className="text-link"
                onClick={() => p.setState("defaultState")}
              >
                {t("review")}
              </button>
            </Alert>
          )}
          {p.state === "expired" && (
            <Alert tone="warning">
              {t("expiredBody")}{" "}
              <button
                className="text-link"
                onClick={() => {
                  p.setState("defaultState");
                  nav.go("login");
                }}
              >
                {t("signin")}
              </button>
            </Alert>
          )}
          {p.state === "validation" && (
            <Alert tone="error">{t("validationBody")}</Alert>
          )}
          {p.values.returnToReview === "yes" &&
            !["review", "profile", "confirmation"].includes(id) && (
              <div className="return-review">
                <Button
                  variant="secondary"
                  onClick={() => {
                    p.set("returnToReview", "");
                    nav.go("review");
                  }}
                >
                  {t("review")}
                </Button>
              </div>
            )}
          {p.state === "loading" ? (
            <Card>
              <Skeleton />
              <Skeleton />
            </Card>
          ) : p.state === "empty" ? (
            <Card>
              <EmptyState
                icon={<Inbox size={28} />}
                title={t("empty")}
                body={t("emptyBody")}
              >
                <Button
                  variant="secondary"
                  onClick={() => p.setState("defaultState")}
                >
                  {t("continue")}
                </Button>
              </EmptyState>
            </Card>
          ) : (
            <fieldset
              disabled={p.state === "disabled"}
              className="screen-fieldset"
            >
              {content}
            </fieldset>
          )}
        </>
      )}
    </OnboardingShell>
  );
}
function VerificationEntry({ phone }: { phone: boolean }) {
  const { set } = usePreview();
  const navigate = useNavigate();
  useEffect(() => {
    set("accountPhase", phone ? "phone" : "email");
    navigate("/signup", {replace: true});
  }, [phone, navigate]);
  return null;
}
function PreviewRoute() {
  const { screen } = useParams();
  const navigate = useNavigate();
  if (screen === "status") return <Navigate to="/profile" replace />;
  if (screen === "email-verification" || screen === "phone-verification") return <VerificationEntry phone={screen === "phone-verification"} />;
  const old = screen ? legacyScreens[screen] : undefined;

  // Dedicated preview routes for public jobs screens
  if (screen === "splash") {
    return <><header className="preview-splash-header"><PageMenu /></header><SplashScreen preview /></>;
  }
  if (screen === "job-detail") {
    return (
      <PublicShell preview="signed-out">
        <PublicJobDetail sample={sampleOpportunity} />
      </PublicShell>
    );
  }
  if (screen === "apply-gate") {
    return (
      <PublicShell preview="signed-out">
        <JobsPage />
        <ApplyGateDialog
          open={true}
          onClose={() => navigate("/jobs")}
          job={SAMPLE_JOBS[0]}
        />
      </PublicShell>
    );
  }
  if (screen === "jobs-states") {
    return <JobsStatePreview />;
  }


  if (old) return <Navigate to={`/${old.screen}${old.section ? `#${old.section}` : ""}`} replace />;
  return <Screen />;
}
export default function PreviewApp() {
  return (
    <PreviewProvider>
      <PreviewRoute />
    </PreviewProvider>
  );
}

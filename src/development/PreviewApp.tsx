import { legacyScreens } from "./screens";
import { guestPreview } from "../app/guestPreview";
import { MyProfile } from "../features/profile/MyProfile";
import { Navigate, useParams } from "react-router-dom";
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
import { RegistrationStatus } from "../features/onboarding/status/RegistrationStatus";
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
import { JobDetailPage } from "../features/jobs/JobDetailPage";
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
  ) : id === "payment" ? (
    <PaymentDetails />
  ) : id === "profile" ? (
    <MyProfile />
  ) : id === "review" ? (
    <Review />
  ) : ["confirmation", "status"].includes(id) ? (
    <RegistrationStatus />
  ) : (
    <StateGallery />
  );
  return (
    <OnboardingShell auth={auth || verification}>
      {nav.index < 0 ? (
        <Navigate to={guestPreview ? "/preview/personal" : "/preview/signup"} replace />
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
            !["review", "profile", "status", "confirmation"].includes(id) && (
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
function PreviewRoute() {
  const { screen } = useParams();
  const old = screen ? legacyScreens[screen] : undefined;

  // Dedicated preview routes for public jobs screens
  if (screen === "splash") {
    return <SplashScreen preview />;
  }
  if (screen === "jobs") {
    return (
      <PublicShell>
        <JobsPage />
      </PublicShell>
    );
  }
  if (screen === "job-detail") {
    return (
      <PublicShell>
        <JobDetailPage />
      </PublicShell>
    );
  }
  if (screen === "apply-gate") {
    return (
      <PublicShell>
        <JobsPage />
        <ApplyGateDialog
          open={true}
          onClose={() => {}}
          job={SAMPLE_JOBS[0]}
        />
      </PublicShell>
    );
  }
  if (screen === "jobs-states") {
    return <JobsStatePreview />;
  }

  if (guestPreview && screen !== "language") {
    const id = old?.screen ?? screen;
    if (old?.section) {
      return <Navigate to={`/preview/${id}#${old.section}`} replace />;
    }
    if (
      id === "signup" ||
      id === "login" ||
      id === "phone-login" ||
      id === "phone-otp" ||
      id === "forgot-password" ||
      id === "reset-password"
    ) {
      return <Navigate to="/preview/personal" replace />;
    }
    return <Screen />;
  }

  const live: Record<string, string> = {
    payment: "/onboarding/payment",
    review: "/onboarding/review",
    status: "/status",
    profile: "/profile",
    confirmation: "/confirmation",
    login: "/login",
    "phone-login": "/phone-login",
    "phone-otp": "/phone-login",
    "forgot-password": "/forgot-password",
    "reset-password": "/forgot-password",
  };
  if (screen && live[screen]) return <Navigate to={live[screen]} replace />;
  if (screen === "personal" || old?.screen === "personal")
    return (
      <Navigate
        to={`/onboarding/personal${old?.section ? `#${old.section}` : ""}`}
        replace
      />
    );
  if (screen === "work" || old?.screen === "work")
    return (
      <Navigate
        to={`/onboarding/work${old?.section ? `#${old.section}` : ""}`}
        replace
      />
    );
  if (screen === "language") return <Navigate to="/language" replace />;
  if (screen === "signup" || old?.screen === "signup")
    return <Navigate to="/register" replace />;
  return old ? (
    <Navigate
      to={`/preview/${old.screen}${old.section ? `#${old.section}` : ""}`}
      replace
    />
  ) : (
    <Screen />
  );
}
export default function PreviewApp() {
  return (
    <PreviewProvider>
      <PreviewRoute />
    </PreviewProvider>
  );
}

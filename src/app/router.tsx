import { WorkerReviews } from "../features/reviews/WorkerReviews";
import { AdminPanel } from "../features/admin/AdminPanel";
import { PaymentPage } from "../features/onboarding/payment-details/PaymentPage";
import { ReviewPage } from "../features/onboarding/review/ReviewPage";
import { ProfilePage } from "../features/profile/ProfilePage";
import { LoginPage } from "../features/auth/LoginPage";
import { SessionStart } from "../features/auth/SessionStart";
import { WorkPreferencesPage } from "../features/onboarding/work-role/WorkPreferencesPage";
import { AboutYouPage } from "../features/onboarding/personal-details/AboutYouPage";
import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  useNavigate,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import { AccountShell } from "../layouts/Header";
import { LanguageSelection } from "../features/auth/LanguageSelection";
import { RegistrationPage } from "../features/auth/RegistrationPage";
import { SplashScreen } from "../features/splash/SplashScreen";
import { PublicShell } from "../layouts/PublicShell";
import { JobsPage } from "../features/jobs/JobsPage";
import { JobDetailPage } from "../features/jobs/JobDetailPage";
import { JOBS_HOME } from "../features/onboarding/routing";
import { OAuthCallback, OAuthResult } from "../features/auth/OAuth";

const PendingPages = import.meta.env.DEV
  ? lazy(() => import("../development/PreviewApp"))
  : null;

function OAuthPreview({ state }: { state: "working" | "email" | "failed" }) {
  const navigate = useNavigate();
  return <OAuthResult state={state} onEmail={() => navigate("/preview/jobs-signed-in")} />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes outside AccountShell */}
        <Route path="/profile/reviews" element={<WorkerReviews/>}/>
        <Route path="/admin/:section?" element={<AdminPanel />} />
        {import.meta.env.DEV && (["signed-out", "signed-in"] as const).map(state => (
          <Route key={state} path={`/preview/jobs-${state}`} element={
            <PublicShell preview={state}><JobsPage signedInPreview={state === "signed-in"} /></PublicShell>
          } />
        ))}
        <Route path="/" element={<SplashScreen />} />
        <Route path="/language" element={<LanguageSelection />} />
        <Route
          path="/jobs"
          element={
            <PublicShell>
              <JobsPage />
            </PublicShell>
          }
        />
        <Route
          path="/jobs/:id"
          element={
            <PublicShell>
              <JobDetailPage />
            </PublicShell>
          }
        />

        <Route
          element={
            <AccountShell>
              <Outlet />
            </AccountShell>
          }
        >
          {import.meta.env.DEV && (["working", "email", "failed"] as const).map(state =>
            <Route key={state} path={`/preview/oauth-${state}`} element={<OAuthPreview state={state} />} />
          )}
          <Route path="/oauth/callback" element={<OAuthCallback />} />
          <Route
            path="/login"
            element={<LoginPage key="login" mode="login" />}
          />
          <Route
            path="/phone-login"
            element={<LoginPage key="phone" mode="phone" />}
          />
          <Route
            path="/forgot-password"
            element={<LoginPage key="forgot" mode="forgot" />}
          />
          <Route
            path="/reset-password"
            element={<Navigate to="/forgot-password" replace />}
          />
          <Route
            path="/change-password"
            element={<LoginPage key="change" mode="change" />}
          />
          <Route path="/start" element={<SessionStart />} />
          <Route path="/register" element={<RegistrationPage />} />
        </Route>
        <Route
          path="/onboarding/work"
          element={<WorkPreferencesPage />}
        />
        <Route
          path="/onboarding/payment"
          element={<PaymentPage />}
        />
        <Route
          path="/onboarding/review"
          element={<ReviewPage />}
        />
        <Route
          path="/status"
          element={<Navigate to="/profile" replace />}
        />
        <Route
          path="/profile"
          element={<ProfilePage view="profile" />}
        />
        <Route
          path="/confirmation"
          element={<ProfilePage view="confirmation" />}
        />
        <Route
          path="/onboarding/personal"
          element={<AboutYouPage />}
        />
        {PendingPages && (
          <Route
            path="/preview/:screen"
            element={
              <Suspense
                fallback={
                  <div className="app-loading" aria-busy="true">
                    Matloob · مطلوب
                  </div>
                }
              >
                <PendingPages />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<Navigate to={JOBS_HOME} replace />} />
      </Routes>
    </BrowserRouter>
  );
}

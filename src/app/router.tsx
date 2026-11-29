import { AdminPanel } from "../features/admin/AdminPanel";
import { PaymentPage } from "../features/onboarding/payment-details/PaymentPage";
import { ReviewPage } from "../features/onboarding/review/ReviewPage";
import { ProfilePage } from "../features/profile/ProfilePage";
import { LoginPage } from "../features/auth/LoginPage";
import { SessionStart } from "../features/auth/SessionStart";
import { WorkPreferencesPage } from "../features/onboarding/work-role/WorkPreferencesPage";
import { AboutYouPage } from "../features/onboarding/personal-details/AboutYouPage";
import { lazy, Suspense, type ReactElement } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AccountShell } from "../layouts/Header";
import { LanguageSelection } from "../features/auth/LanguageSelection";
import { RegistrationPage } from "../features/auth/RegistrationPage";
import { SplashScreen } from "../features/splash/SplashScreen";
import { PublicShell } from "../layouts/PublicShell";
import { JobsPage } from "../features/jobs/JobsPage";
import { JobDetailPage } from "../features/jobs/JobDetailPage";
import { JOBS_HOME } from "../features/onboarding/routing";
import { guestPreview } from "./guestPreview";

const PendingPages = import.meta.env.DEV
  ? lazy(() => import("../development/PreviewApp"))
  : null;

function GuestRedirect({ screen }: { screen: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`/preview/${screen}${search}${hash}`} replace />;
}

function accountPage(live: ReactElement, screen = "personal") {
  return guestPreview ? <GuestRedirect screen={screen} /> : live;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes outside AccountShell */}
        <Route path="/admin/:section?" element={<AdminPanel />} />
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
          <Route
            path="/login"
            element={accountPage(<LoginPage key="login" mode="login" />)}
          />
          <Route
            path="/phone-login"
            element={accountPage(<LoginPage key="phone" mode="phone" />)}
          />
          <Route
            path="/forgot-password"
            element={accountPage(<LoginPage key="forgot" mode="forgot" />)}
          />
          <Route
            path="/reset-password"
            element={<Navigate to="/forgot-password" replace />}
          />
          <Route
            path="/change-password"
            element={accountPage(<LoginPage key="change" mode="change" />)}
          />
          <Route path="/start" element={accountPage(<SessionStart />)} />
          <Route path="/register" element={accountPage(<RegistrationPage />)} />
        </Route>
        <Route
          path="/onboarding/work"
          element={accountPage(<WorkPreferencesPage />, "work")}
        />
        <Route
          path="/onboarding/payment"
          element={accountPage(<PaymentPage />, "payment")}
        />
        <Route
          path="/onboarding/review"
          element={accountPage(<ReviewPage />, "review")}
        />
        <Route
          path="/status"
          element={<Navigate to="/profile" replace />}
        />
        <Route
          path="/profile"
          element={accountPage(<ProfilePage view="profile" />, "profile")}
        />
        <Route
          path="/confirmation"
          element={accountPage(<ProfilePage view="confirmation" />, "confirmation")}
        />
        <Route
          path="/onboarding/personal"
          element={accountPage(<AboutYouPage />, "personal")}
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

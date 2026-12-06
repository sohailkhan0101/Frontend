import {WorkerGovernance,workerPages} from "../features/governance/Worker";
import { WorkerAssignments } from "../features/assignments/Worker";
import { WorkerHiring } from "../features/applications/Worker";
import { guestPreview } from "./guestPreview";
import { QuestionnairePage } from "../features/onboarding/questionnaire/QuestionnairePage";
import { PolicyPage } from "../features/onboarding/review/PolicyPage";
import { WorkerPolicyNotice } from "../features/auth/WorkerPolicyNotice";
import { WorkerReviews } from "../features/reviews/WorkerReviews";
import { AdminRoute } from "../features/admin/AdminRoute";
import { PaymentPage } from "../features/onboarding/payment-details/PaymentPage";
import { ReviewPage } from "../features/onboarding/review/ReviewPage";
import { ProfilePage } from "../features/profile/ProfilePage";
import { LoginPage } from "../features/auth/LoginPage";
import { SessionStart } from "../features/auth/SessionStart";
import { WorkPreferencesPage } from "../features/onboarding/work-role/WorkPreferencesPage";
import { AboutYouPage } from "../features/onboarding/personal-details/AboutYouPage";
import { lazy, Suspense, useState, type ReactNode } from "react";
import {
  BrowserRouter,
  useLocation,
  useNavigate,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import { AccountShell } from "../layouts/Header";
import { PublicJobs, PublicEvents } from "../features/jobs/PublicDiscovery";
import { PublicJobDetail } from "../features/jobs/PublicJobDetail";
import { RegistrationPage } from "../features/auth/RegistrationPage";
import { SplashScreen } from "../features/splash/SplashScreen";
import { readPreference } from "../stores/preferences";
import { LanguageSelectionDialog } from "../features/auth/LanguageSelectionDialog";
import { PublicShell } from "../layouts/PublicShell";
import { JOBS_HOME, hasSelectedLanguage } from "../features/onboarding/routing";
import { OAuthCallback } from "../features/auth/OAuth";

const PreviewRouter = lazy(() => import("../development/PreviewRouter"));

function FirstVisit({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [splashDone, setSplashDone] = useState(false);
  const [languageDone, setLanguageDone] = useState(() =>
    hasSelectedLanguage(readPreference("preferred_locale")),
  );
  if (/^\/policy\/(terms|privacy)$/.test(location.pathname) && new URLSearchParams(location.search).has("lang")) return children;
  if (!splashDone)
    return <SplashScreen onComplete={() => setSplashDone(true)} />;
  if (!languageDone) {
    return (
      <LanguageSelectionDialog
        isOpen
        onContinue={() => {
          setLanguageDone(true);
          if (location.pathname === "/language")
            navigate("/jobs", { replace: true });
          else if (location.pathname === "/jobs") {
            const query = new URLSearchParams(location.search);
            if (query.has("langSelect") || query.has("selectLanguage")) {
              query.delete("langSelect");
              query.delete("selectLanguage");
              navigate(
                {
                  pathname: location.pathname,
                  search: query.toString(),
                  hash: location.hash,
                },
                { replace: true },
              );
            }
          }
        }}
      />
    );
  }
  return children;
}

export function AppRouter() {
  if (guestPreview) return (
    <BrowserRouter basename="/preview">
      <Suspense fallback={<p role="status">Matloob · مطلوب</p>}><PreviewRouter /></Suspense>
    </BrowserRouter>
  );
  return (
    <BrowserRouter>
      <FirstVisit>
        <WorkerPolicyNotice />
        <Routes>
          <Route path="/policy/:kind" element={<PolicyPage />} />
      {workerPages.map(page=><Route key={page} path={page} element={<WorkerGovernance page={page}/>}/>)}
      {["assignments","assignments/updates","assignments/:id"].map(path=><Route key={path} path={path} element={<WorkerAssignments/>}/>)}
      {["applications/:id?","invitations/:id?","jobs/:id/apply"].map(path=><Route key={path} path={path} element={<WorkerHiring/>}/>)}
          <Route path="/reviews/:id" element={<WorkerReviews />} />
          <Route path="/profile/reviews" element={<WorkerReviews />} />
          <Route path="/admin/:section?" element={<AdminRoute />} />
          <Route
            path="/events"
            element={
              <PublicShell>
                <PublicEvents />
              </PublicShell>
            }
          />
          <Route
            path="/events/:id"
            element={
              <PublicShell>
                <PublicEvents />
              </PublicShell>
            }
          />
          <Route path="/" element={<Navigate to="/jobs" replace />} />
          <Route
            path="/language"
            element={<Navigate to="/jobs?langSelect=1" replace />}
          />
          <Route
            path="/jobs"
            element={
              <PublicShell>
                <PublicJobs />
              </PublicShell>
            }
          />
          <Route
            path="/jobs/:id"
            element={
              <PublicShell>
                <PublicJobDetail />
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
            <Route path="/auth/oauth/callback" element={<OAuthCallback />} />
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
          <Route path="/onboarding/work" element={<WorkPreferencesPage />} />
          <Route path="/onboarding/questionnaire" element={<QuestionnairePage />} />
          <Route path="/onboarding/payment" element={<PaymentPage />} />
          <Route path="/onboarding/review" element={<ReviewPage />} />
          <Route path="/status" element={<Navigate to="/profile" replace />} />
          <Route path="/profile" element={<ProfilePage view="profile" />} />
          <Route
            path="/confirmation"
            element={<ProfilePage view="confirmation" />}
          />
          <Route path="/onboarding/personal" element={<AboutYouPage />} />
          <Route path="*" element={<Navigate to={JOBS_HOME} replace />} />
        </Routes>
      </FirstVisit>
    </BrowserRouter>
  );
}

import {WorkerGovernance,workerPages} from "../features/governance/Worker";
import { WorkerAssignments } from "../features/assignments/Worker";
import { WorkerHiring } from "../features/applications/Worker";
import {
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import { AdminPanel } from "../features/admin/AdminPanel";
import { previewAdmin } from "../features/admin/access";
import { OAuthResult } from "../features/auth/OAuth";
import { LoginPage } from "../features/auth/LoginPage";
import { PublicJobs, PublicEvents } from "../features/jobs/PublicDiscovery";
import { PublicJobDetail } from "../features/jobs/PublicJobDetail";
import { JobDetailPage } from "../features/jobs/JobDetailPage";
import { PolicyPage } from "../features/onboarding/review/PolicyPage";
import { WorkerReviews } from "../features/reviews/WorkerReviews";
import { AccountShell } from "../layouts/Header";
import { PublicShell } from "../layouts/PublicShell";
import { usePreferences } from "../stores/preferences";
import { PageMenu } from "./PageMenu";
import PreviewApp from "./PreviewApp";

function Directory() {
  const { locale, setLocale } = usePreferences();
  return (
    <main className="preview-directory">
      <header>
        <h1>{locale === "en" ? "All pages" : "كل الصفحات"}</h1>
        <button
          className="public-lang-pill"
          onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
        >
          {locale === "ar" ? "English" : "العربية"}
        </button>
      </header>
      <PageMenu directory />
    </main>
  );
}
function OAuth({ state }: { state: "working" | "email" | "failed" }) {
  const navigate = useNavigate();
  return (
    <AccountShell>
      <OAuthResult state={state} onEmail={() => navigate("/jobs-signed-in")} />
    </AccountShell>
  );
}
function OnboardingAlias() {
  const { step } = useParams();
  return <Navigate replace to={"/" + step} />;
}
export default function PreviewRouter() {
  return (
    <Routes>
      <Route index element={<Directory />} />
      <Route
        path="admin/:section?"
        element={<AdminPanel viewer={previewAdmin} />}
      />
      <Route
        path="profile/reviews"
        element={
          <AccountShell>
            <WorkerReviews />
          </AccountShell>
        }
      />
      <Route
        path="reviews/:id"
        element={
          <AccountShell>
            <WorkerReviews />
          </AccountShell>
        }
      />
      {workerPages.map(page=><Route key={page} path={page} element={<WorkerGovernance page={page}/>}/>)}
      {["assignments","assignments/updates","assignments/:id"].map(path=><Route key={path} path={path} element={<WorkerAssignments/>}/>)}
      {["applications/:id?","invitations/:id?","jobs/:id/apply"].map(path=><Route key={path} path={path} element={<WorkerHiring/>}/>)}
      <Route path="policy/:kind" element={<PolicyPage />} />
      <Route path="register" element={<Navigate replace to="/signup" />} />
      <Route path="onboarding/:step" element={<OnboardingAlias />} />
      <Route
        path="change-password"
        element={
          <AccountShell>
            <LoginPage mode="change" />
          </AccountShell>
        }
      />
      {(["working", "email", "failed"] as const).map((state) => (
        <Route
          key={state}
          path={"oauth-" + state}
          element={<OAuth state={state} />}
        />
      ))}
      {(["signed-out", "signed-in"] as const).map((state) => (
        <Route
          key={state}
          path={"jobs-" + state}
          element={
            <PublicShell preview={state}>
              <PublicJobs previewWorker={state === "signed-in"} />
            </PublicShell>
          }
        />
      ))}
      <Route
        path="jobs"
        element={
          <PublicShell preview="signed-out">
            <PublicJobs />
          </PublicShell>
        }
      />
      <Route
        path="events/:id?"
        element={
          <PublicShell preview="signed-out">
            <PublicEvents />
          </PublicShell>
        }
      />
      <Route
        path="jobs/:id"
        element={
          <PublicShell preview="signed-out">
            <PublicJobDetail />
          </PublicShell>
        }
      />
      <Route
        path="job/:id"
        element={
          <PublicShell preview="signed-out">
            <JobDetailPage />
          </PublicShell>
        }
      />
      <Route path=":screen" element={<PreviewApp />} />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  );
}

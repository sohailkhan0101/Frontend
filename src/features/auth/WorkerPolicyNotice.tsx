import {useEffect} from "react";
import { Link,useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { authApi } from "../../api/auth.api";
import { staffRole } from "../../api/admin-staff.api";
import { usePreferences } from "../../stores/preferences";
import { session, useSession } from "../../stores/session";
import { Alert } from "../../components/ui/primitives";

// M01 discovers outstanding documents. Acceptance is an explicit policy workflow.
export function WorkerPolicyNotice() {
  const {pathname}=useLocation();
  const auth = useSession();
  const generation = session.generation();
  const { t, locale } = usePreferences();
  const account = useQuery({
    queryKey: ["policy-account", generation],
    queryFn: authApi.me,
    enabled: auth.kind === "access",
    staleTime: Infinity,
  });
  const me = account.data;
  const worker =
    auth.kind === "access" &&
    !!me &&
    !me.must_change_password &&
    me.roles.includes("user") &&
    !me.roles.some((role) => staffRole.safeParse(role).success);
  const policies = useQuery({
    queryKey: ["worker-policy-state", generation, me?.id],
    queryFn: authApi.policyState,
    enabled: worker,
    refetchOnWindowFocus: "always",
  });
  const refreshPolicies=policies.refetch;
  useEffect(()=>{if(!worker)return;const reload=()=>void refreshPolicies();window.addEventListener("worker-policies-updated",reload);return ()=>window.removeEventListener("worker-policies-updated",reload)},[worker,refreshPolicies]);
  if (!worker || /^\/(onboarding|register|preview|policy)(\/|$)/.test(pathname)) return null;
  if (policies.isError)
    return (
      <Alert>
        {t("policyReadFailed")}{" "}
        <button onClick={() => void policies.refetch()}>{t("retry")}</button>
      </Alert>
    );
  if (!policies.data?.outstanding_documents.length) return null;
  return (
    <Alert>
      <strong>{t("outstandingPolicies")}</strong>
      <Link to="/my-policies">{locale==="ar"?"مراجعة السياسات":"Review policies"}</Link>
      <ul>
        {policies.data.outstanding_documents.map((doc) => (
          <li key={doc.version_id}>
            {locale === "ar" ? doc.title_ar || doc.title_en : doc.title_en} ·{" "}
            {doc.version_label}
          </li>
        ))}
      </ul>
    </Alert>
  );
}

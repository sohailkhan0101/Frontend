import {consumeJobContinuation} from "../../../lib/safeNext";
import {
  policyState,
  acceptDocument,
  grantConsent,
  coveredDocument,
  type PolicyState,
} from "./policies";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, FileText, Check } from "lucide-react";
import { usePreferences } from "../../../stores/preferences";
import {
  onboardingApi,
  type RegistrationReview,
} from "../../../api/onboarding.api";
import { useStepDraft } from "../stepDraft";
import { authApi } from "../../../api/auth.api";
import { ApiError, apiError } from "../../../api/client";
import { useApiTask } from "../../../hooks/useApiTask";
import { SaveFeedback } from "../../../components/forms/SaveFeedback";
import { PageHeading } from "../../../components/common/PageHeading";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Dialog,
} from "../../../components/ui/primitives";
import {
  LiveProfileDetails,
  loadDisplayReferences,
} from "../../profile/LiveProfileDetails";
import { OnboardingPage } from "../OnboardingPage";
import { PolicyLinks } from "./PolicyPage";
export function ReviewPage() {
  return (
    <OnboardingPage stepIndex={3}>
      <ReviewEditor />
    </OnboardingPage>
  );
}
const REVIEW_CONSENT_KEYS = [
  "accuracy",
  "termsAndPrivacyAgree",
  "consent",
] as const;

function ReviewEditor() {
  const cache = useStepDraft<Record<string, boolean>>("review");
  const { t, locale } = usePreferences(),
    navigate = useNavigate(),
    task = useApiTask();
  const [data, setData] = useState<RegistrationReview>(),
    [refs, setRefs] = useState<
      Awaited<ReturnType<typeof loadDisplayReferences>>
    >([]),
    [confirm, setConfirm] = useState(false),
    [checks, setChecks] = useState<Record<string, boolean>>({});
  const [policies, setPolicies] = useState<PolicyState>();
  const versions: Record<string, string> = {};
  for (const doc of policies?.outstanding_documents ?? [])
    if (coveredDocument(doc.document_type))
      versions[doc.document_type === "terms_of_use" ? "terms" : "privacy"] =
        doc.version_id;
  const reload = () =>
    void task.run(async () => {
      const review = await onboardingApi.review();
      const state = await policyState();
      setPolicies(state);
      const stored = (await cache.read()) ?? {};
      setChecks({
        ...stored,
        termsAndPrivacyAgree:
          !!stored.termsAndPrivacyAgree && !state.outstanding_documents.length,
        consent:
          !!stored.consent &&
          !state.consent_purposes.some(
            (p) =>
              p.is_required_for_onboarding &&
              (p.decision !== "granted" || p.needs_renewal),
          ),
      });
      setData(review);
      setRefs(await loadDisplayReferences(review));
      if (review.progress.status === "submitted")
        navigate("/profile", { replace: true });
    });
  useEffect(reload, []);
  const allSelected = REVIEW_CONSENT_KEYS.every((key) => !!checks[key]);
  const someSelected = REVIEW_CONSENT_KEYS.some((key) => !!checks[key]);
  const agreed = allSelected;
  function issueTarget(loc: (string | number)[] | null | undefined) {
    const field = String(loc?.[0] ?? "");
    if (/policy|policies|consent/.test(field)) return "/my-policies?return=registration";
    if (/form/.test(field))return "/onboarding/questionnaire?return=review";
    if (/role|language|work|education|credential/.test(field))
      return "/onboarding/work?return=review";
    if (/payment|bank/.test(field)) return "/onboarding/payment?return=review";
    return "/onboarding/personal?return=review";
  }

  function changeChecks(next: Record<string, boolean>) {
    setChecks(next);
    cache.write(next);
  }
  const canConfirm =
    !!data &&
    (data.can_submit ||
      (!!policies &&
        data.issues.length > 0 &&
        data.issues.every((issue) => {
          const section = issue.loc?.[0];
          if (section === "policies")
            return (
              policies.outstanding_documents.length > 0 &&
              policies.outstanding_documents.every((d) =>
                coveredDocument(d.document_type),
              )
            );
          if (section === "consent_purposes")
            return policies.consent_purposes.some(
              (p) =>
                p.code === "profile_review" && p.is_required_for_onboarding,
            );
          return false;
        })));
  function handleSelectAll(checked: boolean) {
    changeChecks(
      Object.fromEntries(REVIEW_CONSENT_KEYS.map((k) => [k, checked])),
    );
  }
  async function submit() {
    setConfirm(false);
    await task.run(async () => {
      if (!agreed || !canConfirm || !data?.editable || !policies) return;
      for (const doc of policies.outstanding_documents.filter((d) =>
        coveredDocument(d.document_type),
      ))
        await acceptDocument(doc, locale);
      for (const purpose of policies.consent_purposes.filter(
        (p) =>
          p.code === "profile_review" &&
          (p.decision !== "granted" || p.needs_renewal),
      ))
        await grantConsent(purpose, locale);
      const ready = await onboardingApi.review();
      setData(ready);
      setPolicies(await policyState());
      if (!ready.can_submit || !ready.editable) {
        setChecks({ ...checks, termsAndPrivacyAgree: false, consent: false });
        throw new ApiError("registration_incomplete", 409);
      }
      try {
        await onboardingApi.submit();
        await cache.clear();
        navigate(consumeJobContinuation()??"/confirmation", { replace: true });
      } catch (error) {
        try {
          const progress = await authApi.progress("access");
          if (progress.status === "submitted") {
            await cache.clear();
            navigate(consumeJobContinuation()??"/confirmation", { replace: true });
            return;
          }
        } catch {
          /* Preserve the original error and require reconciliation. */
        }
        throw error;
      }
    }, true);
  }
  return (
    <div className="registration-review">
      <PageHeading title={t("reviewTitle")} body={t("reviewBody")} />
      <SaveFeedback task={task} reload={reload} />
      {data && (
        <>
          {data.issues.length > 0 && (
            <Alert tone="warning">
              <ul>
                {data.issues.map((issue, index) => (
                  <li key={index}>
                    <a href={issueTarget(issue.loc)}>
                      {locale === "en" ? issue.msg : t("checkField")}
                    </a>
                  </li>
                ))}
              </ul>
            </Alert>
          )}
          <LiveProfileDetails
            review
            data={data}
            references={refs}
            onError={(error) => task.setError(apiError(error))}
            onEdit={
              data.editable
                ? (path) => {
                    const [url, hash] = path.split("#");
                    navigate(`${url}?return=review${hash ? `#${hash}` : ""}`);
                  }
                : undefined
            }
          />
          <Card className="consent-card registration-checklist">
            <div id="checklist" className="section-title">
              <ShieldCheck size={21} />
              <h2>{t("submissionChecklist")}</h2>
            </div>
            <div className="consent-select-all">
              <Checkbox
                label={t("selectAll")}
                checked={allSelected}
                indeterminate={someSelected && !allSelected}
                disabled={!data.editable || task.busy || task.blocked}
                onChange={(e) => handleSelectAll(e.target.checked)}
              />
            </div>
            {REVIEW_CONSENT_KEYS.map((key) => (
              <Checkbox
                key={key}
                label={t(key)}
                checked={!!checks[key]}
                disabled={!data.editable || task.busy || task.blocked}
                onChange={(e) => {
                  const next = { ...checks, [key]: e.target.checked };
                  changeChecks(next);
                }}
              />
            ))}
            <PolicyLinks versions={versions} />
            <div className="step-actions">
              <Button
                variant="ghost"
                disabled={task.busy}
                onClick={() => navigate("/onboarding/payment")}
              >
                {t("back")}
              </Button>
              <Button
                disabled={
                  !agreed || !canConfirm || !data.editable || task.blocked
                }
                onClick={() => setConfirm(true)}
              >
                {t("submit")}
              </Button>
            </div>
          </Card>
        </>
      )}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t("submitTitle")}
      >
        <div className="dialog-illustration">
          <FileText size={32} />
          <Check size={18} />
        </div>
        <p>{t("submitBody")}</p>
        <Alert>{t("liveSubmissionNote")}</Alert>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            {t("cancel")}
          </Button>
          <Button disabled={task.blocked} onClick={() => void submit()}>
            {t("submit")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

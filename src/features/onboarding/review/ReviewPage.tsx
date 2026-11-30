import { RegistrationQuestions } from "../../reviews/WorkerReviews";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, FileText, Check } from "lucide-react";
import { usePreferences } from "../../../stores/preferences";
import {
  onboardingApi,
  type RegistrationReview,
} from "../../../api/onboarding.api";
import {useStepDraft} from "../stepDraft";
import { authApi } from "../../../api/auth.api";
import { apiError } from "../../../api/client";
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
import type { MessageKey } from "../../../i18n/messages";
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
  const cache=useStepDraft<Record<string,boolean>>("review");
  const { t, locale } = usePreferences(),
    navigate = useNavigate(),
    task = useApiTask();
  const [data, setData] = useState<RegistrationReview>(),
    [refs, setRefs] = useState<
      Awaited<ReturnType<typeof loadDisplayReferences>>
    >([]),
    [confirm, setConfirm] = useState(false),
    [legal, setLegal] = useState<MessageKey | null>(null),
    [checks, setChecks] = useState<Record<string, boolean>>({});
  const reload = () =>
    void task.run(async () => {
      const review = await onboardingApi.review();
      setChecks((await cache.read()) ?? {});
      setData(review);
      setRefs(await loadDisplayReferences(review));
      if (review.progress.status === "submitted")
        navigate("/profile", { replace: true });
    });
  useEffect(reload, []);
  const [questions,setQuestions]=useState(false);
  const allSelected = REVIEW_CONSENT_KEYS.every((key) => !!checks[key]);
  const someSelected = REVIEW_CONSENT_KEYS.some((key) => !!checks[key]);
  const agreed = allSelected;

  function handleSelectAll(checked: boolean) {
    setChecks((old) => {
      const next = { ...old };
      for (const key of REVIEW_CONSENT_KEYS) {
        next[key] = checked;
      }
      cache.write(next);
      return next;
    });
  }

  async function submit() {
    setConfirm(false);
    await task.run(async () => {
      if (!agreed || !data?.can_submit || !data.editable) return;
      try {
        await onboardingApi.submit();
        await cache.clear();
        navigate("/confirmation", { replace: true });
      } catch (error) {
        try {
          const progress = await authApi.progress("access");
          if (progress.status === "submitted") {
            await cache.clear();
            navigate("/confirmation", { replace: true });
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
                    {locale === "en" ? issue.msg : t("checkField")}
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
          {data.editable && data.role_preference && <Card>{questions?<RegistrationQuestions roleId={data.role_preference.taxonomy_role_id} back={()=>setQuestions(false)} done={()=>{setQuestions(false);reload();}}/>:<Button variant="secondary" onClick={()=>setQuestions(true)}>{locale==="ar"?"مراجعة أسئلة الدور":"Review role questions"}</Button>}</Card>}
          <Card className="consent-card registration-checklist">
            <div className="section-title">
              <ShieldCheck size={21} />
              <h2>{t("submissionChecklist")}</h2>
            </div>
            <div className="consent-select-all">
              <Checkbox
                label={t("selectAll")}
                checked={allSelected}
                indeterminate={someSelected && !allSelected}
                disabled={!data.editable || task.busy}
                onChange={(e) => handleSelectAll(e.target.checked)}
              />
            </div>
            {REVIEW_CONSENT_KEYS.map((key) => (
              <Checkbox
                key={key}
                label={t(key)}
                checked={!!checks[key]}
                disabled={!data.editable || task.busy}
                onChange={(e) => {
                  const next = { ...checks, [key]: e.target.checked };
                  cache.write(next);
                  setChecks(next);
                }}
              />
            ))}
            <div className="legal-links">
              <button className="text-link" onClick={() => setLegal("terms")}>
                {t("terms")}
              </button>
              <button className="text-link" onClick={() => setLegal("privacy")}>
                {t("privacy")}
              </button>
            </div>
            <p className="field-hint">{t("liveLegalPending")}</p>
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
                  questions || !agreed || !data.can_submit || !data.editable || task.blocked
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
      <Dialog
        open={!!legal}
        onClose={() => setLegal(null)}
        title={legal ? t(legal) : ""}
      >
        <p>{t("liveLegalPending")}</p>
      </Dialog>
    </div>
  );
}

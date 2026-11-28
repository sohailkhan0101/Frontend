import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CandidateProfile, SubmissionConfirmation } from "./CandidateProfile";
import { roleText } from "../../api/taxonomy.api";
import {
  onboardingApi,
  type RegistrationReview,
} from "../../api/onboarding.api";
import { usePreferences } from "../../stores/preferences";
import { useApiTask } from "../../hooks/useApiTask";
import { SaveFeedback } from "../../components/forms/SaveFeedback";
import { OnboardingPage } from "../onboarding/OnboardingPage";
import {
  LiveProfileDetails,
  loadDisplayReferences,
} from "./LiveProfileDetails";
import { progressDestination } from "../onboarding/routing";
import { apiError } from "../../api/client";
export function ProfilePage({ view }: { view: "profile" | "confirmation" }) {
  return (
    <OnboardingPage stepIndex={3} view={view}>
      <ProfileContent view={view} />
    </OnboardingPage>
  );
}
function ProfileContent({ view }: { view: "profile" | "confirmation" }) {
  const task = useApiTask(),
    navigate = useNavigate();
  const [data, setData] = useState<RegistrationReview>(),
    [refs, setRefs] = useState<
      Awaited<ReturnType<typeof loadDisplayReferences>>
    >([]);
  const reload = () =>
    void task.run(async () => {
      const review = await onboardingApi.review();
      setData(review);
      if (view === "confirmation" && review.progress.status !== "submitted") {
        navigate("/profile", { replace: true });
        return;
      }
      if (view === "profile") setRefs(await loadDisplayReferences(review));
    });
  useEffect(reload, [view]);
  const latestReload = useRef(reload);
  latestReload.current = reload;
  useEffect(() => {
    const focus = () => {
      if (document.visibilityState === "visible") latestReload.current();
    };
    document.addEventListener("visibilitychange", focus);
    return () => document.removeEventListener("visibilitychange", focus);
  }, [view]);
  return (
    <>
      <SaveFeedback task={task} reload={reload} />
      {data && (
        <LiveCandidate
          key={data.progress.session_id}
          data={data}
          confirmation={
            view === "confirmation" && data.progress.status === "submitted"
          }
          references={refs}
          onError={(e) => task.setError(apiError(e))}
        />
      )}
    </>
  );
}

function LiveCandidate({
  data,
  confirmation,
  references,
  onError,
}: {
  data: RegistrationReview;
  confirmation: boolean;
  references: Awaited<ReturnType<typeof loadDisplayReferences>>;
  onError: (error: unknown) => void;
}) {
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const person = data.personal_details;
  const storageKey =
    "matloob:profile-photo:" + (person?.id ?? data.progress.session_id);
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(storageKey) || "";
    } catch {
      return "";
    }
  });
  const photo = {
    value,
    save: (image: string) => {
      localStorage.setItem(storageKey, image);
      setValue(image);
    },
  };
  if (confirmation)
    return (
      <SubmissionConfirmation
        photo={photo}
        go={() => navigate("/profile", { replace: true })}
      />
    );
  return (
    <CandidateProfile
      photo={photo}
      name={
        (locale === "ar" ? person?.full_name_ar : person?.full_name_en) ||
        person?.full_name_en ||
        person?.full_name_ar
      }
      role={
        data.role_preference
          ? roleText(data.role_preference.role, locale).name
          : undefined
      }
      status={
        person?.profile_status && person.profile_status !== "onboarding"
          ? person.profile_status
          : data.progress.status
      }
      resume={
        data.editable && data.progress.status === "in_progress"
          ? () => navigate(progressDestination(data.progress))
          : undefined
      }
    >
      {(section) => (
        <LiveProfileDetails
          data={data}
          references={references}
          sectionFilter={section}
          onError={onError}
        />
      )}
    </CandidateProfile>
  );
}

import { useContext, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { questionnaires, type RoleResponse } from "../../reviews/workerRole";
import { loadPrimaryQuestions } from "./loadPrimaryQuestions";
import { OnboardingPage } from "../OnboardingPage";
import { DraftOwner } from "../stepDraft";
import { Questionnaire } from "./Questionnaire";
import { usePreferences } from "../../../stores/preferences";
import { Button } from "../../../components/ui/primitives";

export function QuestionnairePage() {
  return (
    <OnboardingPage stepIndex={1} questionnaire>
      <SavedRoleQuestions />
    </OnboardingPage>
  );
}
function SavedRoleQuestions() {
  const client = useQueryClient();
  const owner = useContext(DraftOwner),
    navigate = useNavigate(),
    [params] = useSearchParams(),
    { t, locale } = usePreferences();
  const [rows, setRows] = useState<RoleResponse[]>(),
    [attempt, setAttempt] = useState(0);
  const next =
    params.get("return") === "review"
      ? "/onboarding/review"
      : "/onboarding/payment";
  const previous =
    "/onboarding/work" +
    (params.get("return") === "review" ? "?return=review" : "");
  const data = useQuery({
    queryKey: ["primary-role-questionnaire", owner, attempt],
    enabled: Boolean(owner),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
    queryFn: loadPrimaryQuestions,
  });
  useEffect(() => {
    if (!data.data || data.isFetching) return;
    const { role, forms } = data.data;
    client.setQueryData(
      ["primary-questionnaire-present", owner],
      forms.length > 0,
    );
    if (!role || !forms.length)
      navigate(!role || params.has("back") ? previous : next, {
        replace: true,
      });
    else setRows(forms);
  }, [
    data.data,
    data.isFetching,
    client,
    owner,
    navigate,
    params,
    previous,
    next,
  ]);
  const replace = (saved: RoleResponse) => {
    setRows((old) =>
      old?.map((row) => (row.response_id === saved.response_id ? saved : row)),
    );
    return saved;
  };
  if (data.isError)
    return (
      <p role="alert">
        {locale === "ar"
          ? "تعذر فتح أسئلة الدور."
          : "Could not open role questions."}{" "}
        <Button onClick={() => void data.refetch()}>{t("retry")}</Button>
      </p>
    );
  if (!rows || !data.data?.role) return <p role="status">{t("working")}</p>;
  const role = data.data.role;
  return (
    <Questionnaire
      key={attempt}
      roleName={(locale === "ar" && role.role.name_ar) || role.role.name_en}
      rows={rows}
      save={async (row, changes) =>
        replace(await questionnaires.save(role.taxonomy_role_id, row, changes))
      }
      upload={async (row, key, file) =>
        replace(
          await questionnaires.upload(role.taxonomy_role_id, row, key, file),
        )
      }
      onBack={() => navigate(previous)}
      onContinue={() => navigate(next)}
      reopen={() => {
        setRows(undefined);
        setAttempt((n) => n + 1);
      }}
    />
  );
}

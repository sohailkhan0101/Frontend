import { useContext, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { questionnaires, type RoleResponse } from "../../reviews/workerRole";
import { loadPrimaryQuestions } from "./loadPrimaryQuestions";
import { OnboardingPage } from "../OnboardingPage";
import { DraftOwner, useStepDraft } from "../stepDraft";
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
  const draft = useStepDraft<{
    version: number;
    answers: RoleResponse["answers"];
  }>("questionnaire");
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
    queryFn: async () => {
      const result = await loadPrimaryQuestions();
      const entries = await Promise.all(
        result.forms.map(async (row) => {
          const cached = await draft.read(row.response_id);
          return [
            row.response_id,
            cached?.version === row.row_version ? cached.answers : {},
          ] as const;
        }),
      );
      return { ...result, initialEdits: Object.fromEntries(entries) };
    },
  });
  useEffect(() => {
    if (!data.data || data.isFetching) return;
    const { role, forms } = data.data;
    if (!role || !forms.length)
      navigate(!role || params.has("back") ? previous : next, {
        replace: true,
      });
    else setRows(forms);
  }, [data.data, data.isFetching, owner, navigate, params, previous, next]);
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
      initialEdits={data.data.initialEdits}
      onDraftChange={(row, answers) => {
        if (answers)
          draft.write({ version: row.row_version, answers }, row.response_id);
        else void draft.clear(row.response_id);
      }}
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

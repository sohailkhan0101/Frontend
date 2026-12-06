import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { usePreview } from "./PreviewContext";
import { usePreferences } from "../stores/preferences";
import { sampleRoleBlueprint } from "./fixtures/roleQuestionnaire";
import { Questionnaire } from "../features/onboarding/questionnaire/Questionnaire";
import { ALL_TAXONOMY_ROLES } from "../features/onboarding/work-role/taxonomyRolesData";
import type { RoleResponse } from "../features/reviews/workerRole";

function readAnswers(key: string): RoleResponse["answers"] {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "{}");
  } catch {
    return {};
  }
}
export function PreviewQuestionnaire() {
  const p = usePreview(),
    nav = useNavigate(),
    { locale } = usePreferences(),
    [params] = useSearchParams();
  const slug = p.values.role || params.get("role") || "event_coordinator";
  const role = ALL_TAXONOMY_ROLES.find((r) => r.slug === slug || r.id === slug);
  const key = "preview.role-questionnaire:" + slug;
  const [row, setRow] = useState<RoleResponse>(() => ({
    response_id: "preview",
    row_version: 1,
    is_required: true,
    blueprint: sampleRoleBlueprint,
    answers: readAnswers(key),
    files: {},
  }));
  if (role?.slug === "data_entry_clerk")
    return <Navigate to="/payment" replace />;
  return (
    <Questionnaire
      roleName={(locale === "ar" && role?.name_ar) || role?.name_en || slug}
      rows={[row]}
      initialEdits={{ preview: readAnswers(key + ":draft") }}
      onDraftChange={(_, answers) => {
        if (answers)
          sessionStorage.setItem(key + ":draft", JSON.stringify(answers));
        else sessionStorage.removeItem(key + ":draft");
      }}
      save={async (r, changes) => {
        const next = {
          ...r,
          answers: { ...r.answers, ...changes },
          row_version: r.row_version + 1,
        };
        setRow(next);
        sessionStorage.setItem(key, JSON.stringify(next.answers));
        return next;
      }}
      onBack={() => nav("/work?role=" + encodeURIComponent(slug))}
      onContinue={() => {
        p.set("role", slug);
        const ret = p.values.returnToReview === "yes";
        p.set("returnToReview", "");
        nav(ret ? "/review" : "/payment");
      }}
      reopen={() => nav(0)}
    />
  );
}

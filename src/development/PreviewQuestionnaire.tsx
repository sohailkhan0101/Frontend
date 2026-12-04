import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { usePreview } from "./PreviewContext";
import { usePreferences } from "../stores/preferences";
import { sampleRoleBlueprint } from "./fixtures/roleQuestionnaire";
import { Questionnaire } from "../features/onboarding/questionnaire/Questionnaire";
import { ALL_TAXONOMY_ROLES } from "../features/onboarding/work-role/taxonomyRolesData";
import type { RoleResponse } from "../features/reviews/workerRole";

export function PreviewQuestionnaire() {
  const p = usePreview(),
    nav = useNavigate(),
    { locale } = usePreferences(),
    [params] = useSearchParams();
  const slug = p.values.role || params.get("role") || "event_coordinator";
  const role = ALL_TAXONOMY_ROLES.find((r) => r.slug === slug || r.id === slug);
  const key = "role-questionnaire:" + slug;
  const [row, setRow] = useState<RoleResponse>(() => ({
    response_id: "preview",
    row_version: 1,
    is_required: true,
    blueprint: sampleRoleBlueprint,
    answers: JSON.parse(p.values[key] || "{}"),
    files: {},
  }));
  if (role?.slug === "data_entry_clerk")
    return <Navigate to="/preview/payment" replace />;
  return (
    <Questionnaire
      roleName={(locale === "ar" && role?.name_ar) || role?.name_en || slug}
      rows={[row]}
      save={async (r, changes) => {
        const next = {
          ...r,
          answers: { ...r.answers, ...changes },
          row_version: r.row_version + 1,
        };
        setRow(next);
        p.set(key, JSON.stringify(next.answers));
        return next;
      }}
      onBack={() => nav("/preview/work?role=" + encodeURIComponent(slug))}
      onContinue={() => {
        const ret = p.values.returnToReview === "yes";
        p.set("returnToReview", "");
        nav(ret ? "/preview/review" : "/preview/payment");
      }}
      reopen={() => nav(0)}
    />
  );
}

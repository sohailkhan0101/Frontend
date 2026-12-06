import {consumeJobContinuation} from "../../lib/safeNext";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { Named } from "../../api/discovery.api";
import { Select } from "../../components/ui/Select";
import { usePreferences } from "../../stores/preferences";

import { workPreferencesApi } from "../../api/work-preferences.api";
import { EducationCorrection } from "./EducationCorrection";
import { isEducationKey, type EducationKey } from "./educationFields";
import { ReviewSession } from "./ReviewSession";
import { authApi } from "../../api/auth.api";
import { progressDestination } from "../onboarding/routing";
import { apiError } from "../../api/client";
import { searchRoles, roleText } from "../../api/taxonomy.api";
import { reviewsApi, reviewCorrections, word, type Summary } from "./data";
import { previewWorker } from "./preview";
import { RoleQuestions } from "./RoleQuestions";
import { questionnaires, roleWorkflow, type RoleResponse } from "./workerRole";
import "./reviews.css";

export function WorkerReviews() {
  return (
    <ReviewSession>
      {(preview) => <WorkerPage preview={preview} />}
    </ReviewSession>
  );
}
function WorkerPage({ preview }: { preview: boolean }) {
  const { locale } = usePreferences(),
    ar = locale === "ar",
    t = (e: string, a: string) => (ar ? a : e),
    nav = useNavigate();
  const location = useLocation();
  const [advertisedRole, setAdvertisedRole] = useState<Named | undefined>(() =>
    preview ? undefined : location.state?.addRole,
  );
  const { id = "" } = useParams();
  const setId = (value: string) =>
    nav(value ? "/reviews/" + encodeURIComponent(value) : "/profile/reviews");
  const [params, setParams] = useSearchParams();
  const resumed = params.get("occupation") || "";
  const [messages, setMessages] = useState(false),
    [offset, page] = useState(0),
    [edit, setEdit] = useState(!!advertisedRole || !!resumed),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [education, setEducation] = useState<{
    recordId: string;
    field: EducationKey;
    instruction: string;
  }>();
  const store = preview ? previewWorker : reviewsApi;
  const list = useQuery({
    queryKey: ["mine", offset],
    enabled: !id && !messages && !edit,
    queryFn: () => store.mine(offset, 10),
  });
  const notes = useQuery({
    queryKey: ["notes", offset],
    enabled: messages && !id,
    queryFn: () => store.notifications(offset, 10),
  });
  const own = useQuery({
    queryKey: ["own", id],
    enabled: !!id,
    queryFn: () => store.own(id),
  });
  const r = own.data;
  const primary = useQuery({
    queryKey: ["review-primary-role", id],
    enabled:
      !!r &&
      !preview &&
      r.review_scope === "profile" &&
      r.status === "changes_requested" &&
      r.corrections.some((c) => c.field_key.split(".")[0] === "forms"),
    queryFn: workPreferencesApi.get,
  });
  const back = () => {
    setId("");
    setEdit(false);
    setError("");
  };
  async function amend() {
    if (busy) return;
    setBusy(true);
    try {
      await store.amend();
      nav(preview ? "/personal" : "/onboarding/personal");
    } catch {
      if (!preview) {
        try {
          const progress = await authApi.progress("access");
          if (progress.status === "in_progress") {
            nav(progressDestination(progress));
            return;
          }
        } catch {
          /* Keep the amendment error visible. */
        }
      }
      setError(t("Could not reopen the profile.", "تعذّر فتح الملف للتعديل."));
    } finally {
      setBusy(false);
    }
  }
  const active = id ? own : messages ? notes : list;
  return (
    <main className="worker-reviews">
      <Link to={preview ? "/profile" : "/profile"}>
        {t("My profile", "ملفي")}
      </Link>
      <h1>{t("My reviews", "مراجعاتي")}</h1>
      {edit && (!id || r) ? (
        <RoleSubmission
          preview={preview}
          revision={r}
          resumeRole={resumed}
          resumeYears={params.get("experience") ?? ""}
          remember={(role, years) =>
            setParams(
              { occupation: role, ...(years ? { experience: years } : {}) },
              { replace: true },
            )
          }
          advertisedRole={
            r?.review_scope === "profile" ? primary.data?.role : advertisedRole
          }
          finishProfile={
            r?.review_scope === "profile"
              ? () => nav("/onboarding/review")
              : undefined
          }
          back={() => {
            setAdvertisedRole(undefined);
            setParams({}, { replace: true });
            setEdit(false);
          }}
          done={(newId) => {
            const next=consumeJobContinuation();if(next){nav(next);return;}
            setAdvertisedRole(undefined);
            setId(newId);
            setEdit(false);
            if (id === newId) void own.refetch();
          }}
        />
      ) : id ? (
        <>
          <button onClick={back}>{t("Back", "رجوع")}</button>
          {r && (
            <>
              <h2>
                {word(r.review_scope, ar)} · {word(r.status, ar)}
              </h2>
              <p>
                {t("Submission", "النسخة")} {r.revision} ·{" "}
                {new Date(r.submitted_at).toLocaleDateString(locale)}
              </p>
              {reviewCorrections(r.corrections).map((c, i) => (
                <p key={i}>
                  <strong>
                    {word(c.field_key.split(".").at(-1) || "personal", ar)}
                  </strong>{" "}
                  · {c.instruction}
                  {r.review_scope === "profile" &&
                    r.status === "changes_requested" &&
                    c.field_key.split(".")[0] === "forms" &&
                    !preview && (
                      <button
                        disabled={primary.isPending}
                        onClick={() =>
                          primary.data ? setEdit(true) : primary.refetch()
                        }
                      >
                        {primary.data
                          ? t("Correct questionnaire", "تصحيح الاستبيان")
                          : t(
                              "Reload primary role",
                              "إعادة تحميل الدور الأساسي",
                            )}
                      </button>
                    )}
                  {r.review_scope === "profile" &&
                    r.status === "changes_requested" &&
                    (preview || c.field_key.split(".")[0] !== "forms") &&
                    !isEducationKey(c.field_key) && (
                      <Link
                        to={
                          (preview ? "/" : "/onboarding/") +
                          (/bank|payment|iban/.test(c.field_key)
                            ? "payment"
                            : /role|work|language|forms/.test(c.field_key)
                              ? "work"
                              : "personal") +
                          "?return=review"
                        }
                      >
                        {t("Edit section", "تعديل القسم")}
                      </Link>
                    )}
                  {r.review_scope === "profile" &&
                    r.status === "changes_requested" &&
                    isEducationKey(c.field_key) &&
                    c.target_record_id && (
                      <button
                        type="button"
                        className="review-link"
                        onClick={() => {
                          if (c.target_record_id && isEducationKey(c.field_key))
                            setEducation({
                              recordId: c.target_record_id,
                              field: c.field_key,
                              instruction: c.instruction,
                            });
                        }}
                      >
                        {t("Edit field", "تعديل الحقل")}
                      </button>
                    )}
                </p>
              ))}
              {education && (
                <EducationCorrection
                  {...education}
                  ar={ar}
                  preview={preview}
                  close={() => setEducation(undefined)}
                />
              )}
              <h3>{t("History", "السجل")}</h3>
              <ul>
                {r.history.map((h, i) => (
                  <li key={i}>
                    {word(h.action_type, ar)} ·{" "}
                    {new Date(h.occurred_at).toLocaleString(locale)}
                  </li>
                ))}
              </ul>
              {r.review_scope === "profile" &&
                r.status === "changes_requested" && (
                  <Link to={preview ? "/review" : "/onboarding/review"}>
                    {t("Review and resubmit", "مراجعة وإعادة التقديم")}
                  </Link>
                )}
              {r.review_scope === "profile" && r.status === "approved" && (
                <button disabled={busy} onClick={() => void amend()}>
                  {t("Amend profile", "تعديل الملف")}
                </button>
              )}
              {r.review_scope === "role" &&
                ["approved", "changes_requested"].includes(r.status) && (
                  <button onClick={() => setEdit(true)}>
                    {t("Revise role", "تعديل الدور")}
                  </button>
                )}
            </>
          )}
        </>
      ) : (
        <>
          <div className="review-tools">
            <button
              aria-pressed={!messages}
              onClick={() => {
                setMessages(false);
                page(0);
              }}
            >
              {t("Reviews", "المراجعات")}
            </button>
            <button
              aria-pressed={messages}
              onClick={() => {
                setMessages(true);
                page(0);
              }}
            >
              {t("Decision messages", "رسائل القرارات")}
            </button>
            <button onClick={() => setEdit(true)}>
              {t("Add work role", "إضافة دور مهني")}
            </button>
          </div>
          {messages ? (
            <ul>
              {notes.data?.map((n) => (
                <li key={n.id}>
                  <button onClick={() => setId(n.review_id)}>{n.title}</button>{" "}
                  {n.message} ·{" "}
                  {new Date(n.created_at).toLocaleDateString(locale)}
                </li>
              ))}
            </ul>
          ) : (
            <ul>
              {list.data?.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setId(r.id)}>
                    {word(r.review_scope, ar)} · {word(r.status, ar)}
                  </button>{" "}
                  {new Date(r.submitted_at).toLocaleDateString(locale)}
                </li>
              ))}
            </ul>
          )}
          {!active.isPending &&
            !active.isError &&
            !(messages ? notes.data : list.data)?.length && (
              <p>{t("No records to display.", "لا توجد سجلات.")}</p>
            )}
          <div className="review-tools">
            <button disabled={!offset} onClick={() => page(offset - 10)}>
              {t("Previous", "السابق")}
            </button>
            <button
              disabled={(messages ? notes.data : list.data)?.length !== 10}
              onClick={() => page(offset + 10)}
            >
              {t("Next", "التالي")}
            </button>
          </div>
        </>
      )}
      {active.isError && (
        <p role="alert">
          {t("Could not load reviews.", "تعذّر تحميل المراجعات.")}{" "}
          <button onClick={() => void active.refetch()}>
            {t("Retry", "إعادة المحاولة")}
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
function RoleSubmission({
  resumeRole,
  resumeYears,
  remember,
  finishProfile,
  advertisedRole,
  preview,
  revision,
  back,
  done,
}: {
  preview: boolean;
  finishProfile?: () => void;
  resumeRole: string;
  resumeYears: string;
  remember: (role: string, years: string) => void;
  advertisedRole?: Named;
  revision?: Summary;
  back: () => void;
  done: (id: string) => void;
}) {
  const { locale } = usePreferences(),
    ar = locale === "ar",
    t = (e: string, a: string) => (ar ? a : e);
  const [search, find] = useState(""),
    [role, choose] = useState(resumeRole || advertisedRole?.id || ""),
    [experience, setExperience] = useState(resumeYears),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [changingOccupation, setChangingOccupation] = useState(false);
  const [responses, setResponses] = useState<RoleResponse[]>();
  const [unsaved, setUnsaved] = useState<Record<number, boolean>>({});
  const [writing, setWriting] = useState<Record<number, boolean>>({});
  const uploading = Object.values(writing).some(Boolean);
  const [generation, setGeneration] = useState(0);
  const [checkReview, setCheckReview] = useState(false);
  async function open() {
    setResponses(await questionnaires.open(role));
    setUnsaved({});
    setGeneration((n) => n + 1);
  }
  const roles = useQuery({
    queryKey: ["choices", search],
    enabled: !preview && !advertisedRole,
    queryFn: () => searchRoles(search),
  });
  const sampleRoles = [
    ["usher", "Event Usher", "مرشد فعاليات"],
    ["av", "AV Technician", "فني صوت وصورة"],
  ];
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(
        apiError(e).status === 409
          ? t(
              "This submission changed. Reopen it before retrying.",
              "تغيّرت النسخة. أعد فتحها قبل المحاولة.",
            )
          : apiError(e).safeMessage ||
              t(
                "Could not submit the role. Please try again.",
                "تعذّر إرسال الدور. أعد المحاولة.",
              ),
      );
    } finally {
      setBusy(false);
    }
  }
  const years = experience.trim() ? Number(experience) : undefined;
  async function submit() {
    if (preview) {
      const r = sampleRoles.find((r) => r[0] === role)!;
      done(previewWorker.submitRole([r[1], r[2]], years, revision).id);
      return;
    }
    if (!responses) {
      if (!resumeRole && (!revision || changingOccupation))
        await roleWorkflow.stage(role, years);
      remember(role, experience);
      await open();
      return;
    }
    if (finishProfile) {
      finishProfile();
      return;
    }
    try {
      done((await roleWorkflow.submit(role, years, revision)).id);
    } catch (error) {
      const status = apiError(error).status;
      if (!status || status >= 500 || status === 409) setCheckReview(true);
      throw error;
    }
  }
  return (
    <>
      <button onClick={back} disabled={busy || uploading}>
        {t("Back", "رجوع")}
      </button>
      <form
        className="review-form"
        onSubmit={(e) => {
          e.preventDefault();
          void run(submit);
        }}
      >
        <fieldset
          disabled={busy || !!responses || !!resumeRole || !!finishProfile}
        >
          <legend>{t("Occupational role", "الدور المهني")}</legend>
          {revision?.review_scope === "role" && !resumeRole && !preview && (
            <label>
              <input
                type="checkbox"
                checked={changingOccupation}
                onChange={(e) => {
                  setChangingOccupation(e.target.checked);
                  choose("");
                }}
              />
              {t(
                "Change to a different occupation",
                "تغيير الدور إلى مهنة أخرى",
              )}
            </label>
          )}
          {advertisedRole ? (
            <p>
              {ar
                ? advertisedRole.name_ar || advertisedRole.name_en
                : advertisedRole.name_en}
            </p>
          ) : (
            <>
              <label>
                {t("Search roles", "البحث عن دور")}
                <input
                  value={search}
                  onChange={(e) => {
                    find(e.target.value);
                    choose("");
                  }}
                />
              </label>
              <Select
                label={t("Role", "الدور")}
                value={role}
                onValueChange={choose}
              >
                <option value="">{t("Choose a role", "اختر دوراً")}</option>
                {preview
                  ? sampleRoles
                      .filter((r) =>
                        r
                          .join(" ")
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((r) => (
                        <option key={r[0]} value={r[0]}>
                          {ar ? r[2] : r[1]}
                        </option>
                      ))
                  : roles.data?.map((r) => (
                      <option key={r.id} value={r.id}>
                        {roleText(r, locale).name}
                      </option>
                    ))}
              </Select>
            </>
          )}
          {!finishProfile && (
            <label>
              {word("experience_years", ar)}
              <input
                type="number"
                min="0"
                step=".01"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
              />
            </label>
          )}
        </fieldset>
        {responses?.map((r, i) => (
          <RoleQuestions
            key={generation + ":" + i}
            role={role}
            response={r}
            ar={ar}
            update={(next) =>
              setResponses((old) => old?.map((v, j) => (j === i ? next : v)))
            }
            disabled={busy}
            writing={(active) => setWriting((old) => ({ ...old, [i]: active }))}
            dirty={(active) => setUnsaved((old) => ({ ...old, [i]: active }))}
          />
        ))}
        {responses && (
          <button
            type="button"
            disabled={busy || uploading}
            onClick={() => void run(open)}
          >
            {t("Reload saved answers", "إعادة تحميل الإجابات المحفوظة")}
          </button>
        )}
        {checkReview && (
          <Link to="/profile/reviews" onClick={back}>
            {t(
              "Check My Reviews before retrying",
              "تحقق من مراجعاتي قبل إعادة المحاولة",
            )}
          </Link>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          disabled={
            checkReview || busy || !role || Object.values(unsaved).some(Boolean)
          }
          type="submit"
        >
          {!preview && !responses
            ? t("Open role questionnaire", "فتح استبيان الدور")
            : finishProfile
              ? t("Review and resubmit", "مراجعة وإعادة التقديم")
              : t("Submit for review", "إرسال للمراجعة")}
        </button>
      </form>
    </>
  );
}

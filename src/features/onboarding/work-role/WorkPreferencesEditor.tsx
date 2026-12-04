import { evaluate } from "../../admin/forms/rules";
import { questionnaires, type RoleResponse } from "../../reviews/workerRole";
import { RoleQuestions } from "../../reviews/RoleQuestions";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  referenceDataApi,
  type LocationOption,
} from "../../../api/reference-data.api";
import { completedPages } from "../onboarding-progress";
import { useStepDraft } from "../stepDraft";
import { authApi } from "../../../api/auth.api";
import { ApiError, apiError, needsReconciliation } from "../../../api/client";
import {
  workPreferencesApi,
  locationScheduleApi,
  type LocationSchedule,
  type WorkPreference,
} from "../../../api/work-preferences.api";
import type { TaxonomyRole } from "../../../api/taxonomy.api";
import { PageHeading } from "../../../components/common/PageHeading";
import {
  Alert,
  Button,
  Card,
  Dialog,
  Input,
  Checkbox,
  Select,
} from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import { workPreferencesSchema } from "../../../schemas/work-preferences.schema";
import { allowsNumericInput } from "../../../utils/numeric-input";
import { RegistrationError } from "../../auth/RegistrationError";
import { RolePicker } from "./RolePicker";
import { useRoleSearch } from "./useRoleSearch";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LiveSkillsFields } from "./LiveSkillsFields";
import {
  loadSkills,
  saveSkills,
  validateSkills,
  skillsFieldErrors,
  type SkillsErrors,
  type SkillsState,
} from "./skills.service";

export function WorkPreferencesEditor() {
  const cache = useStepDraft<{
    selected: TaxonomyRole | null;
    experience: string;
    skills: SkillsState;
    location: string[];
    time: LocationSchedule["time_periods"];
  }>("work");
  const dirty = useRef(false);
  const { t, locale } = usePreferences();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [skills, setSkills] = useState<SkillsState>();
  const [validated, setValidated] = useState(false);
  const [serverErrors, setServerErrors] = useState<SkillsErrors>({});
  const skillErrors = {
    ...serverErrors,
    ...(validated && skills ? skillsFieldErrors(skills) : {}),
  };
  const [search, setSearch] = useState("");
  const results = useRoleSearch(search);
  const [selected, setSelected] = useState<TaxonomyRole | null>(null);
  const [saved, setSaved] = useState<WorkPreference | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [reconcile, setReconcile] = useState(false);
  const [reloadDialog, setReloadDialog] = useState(false);
  const [success, setSuccess] = useState(false);
  const [schedule, setSchedule] = useState<LocationSchedule>();
  const [cities, setCities] = useState<LocationOption[]>([]);
  const [location, setLocation] = useState<string[]>([]);
  const [time, setTime] = useState<LocationSchedule["time_periods"]>([]);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const lock = useRef(false);
  const form = useForm({
    shouldFocusError: false,
    defaultValues: { roleId: "", experience: "" },
    resolver: zodResolver(workPreferencesSchema),
  });
  const { reset } = form;
  const experience = form.watch("experience");
  useEffect(() => {
    if (dirty.current && loaded && skills)
      cache.write({ selected, experience, skills, location, time });
  }, [cache, selected, experience, skills, location, time, loaded]);
  useEffect(() => {
    let disposed = false;
    setLoading(true);
    setError(null);
    setSuccess(false);
    void Promise.all([
      workPreferencesApi.get(),
      loadSkills(),
      cache.read(),
      locationScheduleApi.get(),
      referenceDataApi.cities(),
    ])
      .then(([value, extras, draft, preferences, options]) => {
        if (disposed) return;
        const versions = (rows: { id: string; row_version: number }[]) =>
          rows
            .map((r) => r.id + "@" + r.row_version)
            .sort()
            .join(",");
        const baseline = (state: SkillsState) =>
          [
            versions([
              ...state.educations.flatMap((r) => (r.saved ? [r.saved] : [])),
              ...state.removedEducation,
            ]),
            versions([
              ...state.languages.flatMap((r) => (r.saved ? [r.saved] : [])),
              ...state.removedLanguages,
            ]),
            versions([
              ...state.credentials.flatMap((r) => (r.saved ? [r.saved] : [])),
              ...state.removedDocuments,
            ]),
          ].join("|");
        const staleDraft = draft && baseline(draft.skills) !== baseline(extras);
        setSkills(
          draft
            ? {
                ...draft.skills,
                levels: extras.levels,
                types: extras.types,
                languageOptions: extras.languageOptions,
              }
            : extras,
        );
        setSchedule(preferences);
        setCities(options.cities);
        setLocation(draft?.location ?? preferences.city_ids);
        setTime(draft?.time ?? preferences.time_periods);
        setValidated(false);
        setServerErrors({});
        setSaved(value);
        setSelected(draft ? draft.selected : value?.role || null);
        reset({
          roleId: draft
            ? draft.selected?.id || ""
            : value?.taxonomy_role_id || "",
          experience: draft
            ? draft.experience
            : value?.experience_years == null
              ? ""
              : String(value.experience_years),
        });
        setLoaded(true);
        setReconcile(!!staleDraft);
        if (staleDraft) setError(new ApiError("registration_conflict", 409));
      })
      .catch((problem) => {
        if (!disposed) setError(apiError(problem));
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [attempt, reset]);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  const cooldown = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const mutation = useMutation({
    mutationFn: (values: { roleId: string; experience: string }) =>
      saved &&
      saved.taxonomy_role_id === values.roleId &&
      saved.experience_years ===
        (values.experience === "" ? null : Number(values.experience))
        ? Promise.resolve(saved)
        : workPreferencesApi.save(
            values.roleId,
            values.experience === "" ? null : Number(values.experience),
            saved?.row_version,
          ),
    retry: false,
    gcTime: 0,
  });
  const [phase, setPhase] = useState<"role" | "questions" | "preferences">(
    "role",
  );
  const [responses, setResponses] = useState<RoleResponse[]>([]);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [writing, setWriting] = useState(false);
  const [opening, setOpening] = useState(false);
  const ar = locale === "ar";
  const busy =
    opening || loading || mutation.isPending || form.formState.isSubmitting;
  useEffect(() => {
    if (!error) return;
    document
      .querySelectorAll<HTMLDetailsElement>(".optional-section")
      .forEach((section) => {
        if (section.querySelector('[aria-invalid="true"]')) section.open = true;
      });
  }, [error]);
  const save = form.handleSubmit(
    async (values) => {
      if (lock.current || !loaded || reconcile || cooldown) return;
      if (!skills || !schedule) return;
      if (phase === "role") {
        lock.current = true;
        setOpening(true);
        setError(null);
        try {
          const role = await mutation.mutateAsync(values);
          setSaved(role);
          const answers = await questionnaires.open(role.taxonomy_role_id);
          setResponses(answers);
          setPending({});
          setPhase(answers.length ? "questions" : "preferences");
        } catch (problem) {
          const failure = apiError(problem);
          setError(failure);
          if (needsReconciliation(failure)) setReconcile(true);
        } finally {
          lock.current = false;
          setOpening(false);
        }
        return;
      }
      const preferencesChanged =
        location.join() !== schedule.city_ids.join() ||
        time.join() !== schedule.time_periods.join();
      if (preferencesChanged && (!location.length || !time.length)) {
        setError(new ApiError("work_locations_incomplete", 422));
        return;
      }
      setValidated(true);
      setServerErrors({});
      try {
        validateSkills(skills);
      } catch (problem) {
        setError(apiError(problem));
        return;
      }
      lock.current = true;
      setError(null);
      setSuccess(false);
      let committed = false;
      try {
        if (preferencesChanged)
          setSchedule(await locationScheduleApi.save(schedule, location, time));
        const value = await mutation.mutateAsync(values);
        setSaved(value);
        setSelected(value.role);
        reset({
          roleId: value.taxonomy_role_id,
          experience:
            value.experience_years == null
              ? ""
              : String(value.experience_years),
        });
        await saveSkills(skills, () => setSkills({ ...skills }));
        committed = true;
        const progress = await authApi.progress("access");
        if (!completedPages(progress)[1])
          throw new ApiError("work_progress_pending");
        dirty.current = false;
        await cache.clear();
        setSuccess(true);
        navigate(
          params.get("return") === "review"
            ? "/onboarding/review"
            : "/onboarding/payment",
        );
      } catch (problem) {
        const failure = apiError(problem);
        setServerErrors(
          Object.fromEntries(
            Object.keys(failure.fields)
              .filter((key) => key.includes("."))
              .map((key) => [
                key,
                failure.fields[key] === "duplicateLanguage"
                  ? "duplicateLanguage"
                  : "checkField",
              ]),
          ),
        );
        setError(committed ? new ApiError("work_progress_pending") : failure);
        if (committed || needsReconciliation(failure)) setReconcile(true);
        if (failure.status === 429) {
          setNow(Date.now());
          setRetryAt(Date.now() + Math.max(1, failure.retryAfter) * 1000);
        }
        if (failure.code === "invalid_worker_role")
          form.setError("roleId", { message: "chooseWorkRole" });
        if (failure.fields.experience_years)
          form.setError("experience", { message: "workExperienceInvalid" });
      } finally {
        lock.current = false;
        mutation.reset();
      }
    },
    () => {
      setValidated(true);
      setError(new ApiError("form_incomplete", 422));
    },
  );
  const incomplete = responses.some((r) => {
    if (!r.is_required && !Object.keys(r.answers).length) return false;
    return evaluate(r.blueprint, r.answers).visible.some((q) => {
      const value = r.answers[q.question_key];
      return (
        q.is_required &&
        !r.files[q.question_key] &&
        (value == null ||
          value === "" ||
          (Array.isArray(value) && !value.length))
      );
    });
  });
  if (phase === "questions" && saved)
    return (
      <div className="form-stack">
        <PageHeading
          title={ar ? "أسئلة الدور" : "Role questions"}
          body={
            ar ? saved.role.name_ar || saved.role.name_en : saved.role.name_en
          }
        />
        {responses.map((r) => (
          <RoleQuestions
            key={r.response_id}
            role={saved.taxonomy_role_id}
            response={r}
            ar={ar}
            disabled={writing}
            writing={setWriting}
            dirty={(v) => setPending((old) => ({ ...old, [r.response_id]: v }))}
            update={(next) =>
              setResponses((old) =>
                old.map((item) =>
                  item.response_id === r.response_id ? next : item,
                ),
              )
            }
          />
        ))}
        <Button
          variant="ghost"
          disabled={writing || Object.values(pending).some(Boolean)}
          onClick={() => setPhase("role")}
        >
          {t("back")}
        </Button>
        {incomplete && (
          <p>
            {ar
              ? "أكمل الإجابات المطلوبة واحفظها للمتابعة."
              : "Complete and save the required answers to continue."}
          </p>
        )}
        <Button
          disabled={
            incomplete || writing || Object.values(pending).some(Boolean)
          }
          onClick={() => setPhase("preferences")}
        >
          {t("next")}
        </Button>
      </div>
    );
  return (
    <>
      <PageHeading title={t("workSkillsTitle")} body={t("workSkillsBody")} />
      <form onSubmit={save} noValidate className="work-preferences-form">
        <RegistrationError error={error} />
        {reconcile && <Alert tone="warning">{t("workReloadNeeded")}</Alert>}
        {(reconcile || (!loaded && error)) && (
          <Button
            variant="secondary"
            disabled={busy || cooldown > 0}
            onClick={() =>
              loaded ? setReloadDialog(true) : setAttempt((value) => value + 1)
            }
          >
            {t(loaded ? "reloadWorkPreferences" : "retry")}
          </Button>
        )}
        <fieldset
          className="screen-fieldset"
          disabled={busy || !loaded || reconcile}
        >
          {phase === "preferences" && (
            <div className="step-actions">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPhase("role")}
              >
                {ar ? "تعديل الدور" : "Edit role"}
              </Button>
              {!!responses.length && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setPhase("questions")}
                >
                  {ar ? "تعديل إجابات الدور" : "Edit role answers"}
                </Button>
              )}
            </div>
          )}
          {phase === "role" && (
            <RolePicker
              search={search}
              onSearch={setSearch}
              {...results}
              selected={selected}
              onSelect={(role) => {
                dirty.current = true;
                setSelected(role);
                setSearch("");
                form.setValue("roleId", role ? role.id : "", {
                  shouldValidate: false,
                  shouldDirty: true,
                });
                if (!role) {
                  form.clearErrors("roleId");
                }
                setSuccess(false);
              }}
              validation={
                form.formState.errors.roleId ? t("chooseWorkRole") : undefined
              }
            />
          )}
          <Card>
            <div className="section-title">
              <h2>{t("work")}</h2>
            </div>
            <div className="form-grid">
              <Input
                label={`${t("experience")} · ${t("optional")}`}
                type="number"
                min={0}
                max={999.9}
                step="0.1"
                inputMode="decimal"
                unit={t("years")}
                value={form.watch("experience")}
                onChange={(e) => {
                  if (allowsNumericInput(e.target.value, true)) {
                    dirty.current = true;
                    form.setValue("experience", e.target.value, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                    setSuccess(false);
                  }
                }}
                error={
                  form.formState.errors.experience
                    ? t("workExperienceInvalid")
                    : undefined
                }
              />
              {phase === "preferences" && (
                <div className="form-stack">
                  <Select
                    searchable
                    label={t("preferredLocation")}
                    value=""
                    onValueChange={(id) => {
                      if (id && !location.includes(id)) {
                        dirty.current = true;
                        setLocation([...location, id]);
                      }
                    }}
                  >
                    <option value="" disabled>
                      {t("select")}
                    </option>
                    {cities
                      .filter((c) => !location.includes(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {locale === "ar" ? c.name_ar || c.name_en : c.name_en}
                        </option>
                      ))}
                  </Select>
                  <div className="forms-inline">
                    {location.map((id) => {
                      const city =
                        cities.find((c) => c.id === id) ??
                        schedule?.cities.find((c) => c.id === id);
                      if (!city) return null;
                      const name =
                        locale === "ar"
                          ? city.name_ar || city.name_en
                          : city.name_en;
                      return (
                        <Button
                          key={id}
                          variant="secondary"
                          aria-label={
                            (locale === "ar" ? "إزالة " : "Remove ") + name
                          }
                          onClick={() => {
                            dirty.current = true;
                            setLocation(location.filter((c) => c !== id));
                          }}
                        >
                          {name} ×
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            {phase === "preferences" && (
              <fieldset>
                <legend>{t("preferredTime")}</legend>
                {(["morning", "night"] as const).map((period) => (
                  <Checkbox
                    key={period}
                    checked={time.includes(period)}
                    label={t(period)}
                    onChange={(e) => {
                      dirty.current = true;
                      setTime(
                        e.target.checked
                          ? [...time, period]
                          : time.filter((v) => v !== period),
                      );
                    }}
                  />
                ))}
              </fieldset>
            )}
          </Card>
          {phase === "preferences" && skills && (
            <LiveSkillsFields
              draft={skills}
              errors={skillErrors}
              changed={(field) => {
                setServerErrors((old) =>
                  Object.fromEntries(
                    Object.entries(old).filter(([key]) =>
                      field
                        ? key !== field
                        : [
                            ...skills.educations,
                            ...skills.languages,
                            ...skills.credentials,
                          ].some((row) => key.startsWith(`${row.key}.`)),
                    ),
                  ),
                );
                dirty.current = true;
                setSkills({ ...skills });
                setSuccess(false);
              }}
            />
          )}
        </fieldset>
        {busy && <p role="status">{t("working")}</p>}
        {success && <Alert tone="success">{t("workPreferencesSaved")}</Alert>}
        <div className="step-actions">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              navigate(
                params.get("return") === "review"
                  ? "/onboarding/review"
                  : "/onboarding/personal",
              )
            }
          >
            {t("back")}
          </Button>
          <Button
            type="submit"
            disabled={busy || !loaded || reconcile || cooldown > 0}
          >
            {cooldown
              ? `${t("retry")} (${cooldown}${locale === "ar" ? "ث" : "s"})`
              : phase === "role"
                ? ar
                  ? "حفظ الدور والمتابعة"
                  : "Save role and continue"
                : t("next")}
          </Button>
        </div>
      </form>
      <Dialog
        open={reloadDialog}
        onClose={() => setReloadDialog(false)}
        title={t("reloadWorkPreferences")}
      >
        <p>{t("workReloadWarning")}</p>
        <Button
          onClick={() => {
            setReloadDialog(false);
            dirty.current = false;
            void cache.clear().then(() => setAttempt((value) => value + 1));
          }}
        >
          {t("reloadWorkPreferences")}
        </Button>
        <Button variant="secondary" onClick={() => setReloadDialog(false)}>
          {t("cancel")}
        </Button>
      </Dialog>
    </>
  );
}

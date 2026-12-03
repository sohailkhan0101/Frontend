import { z } from "zod";
import { skillsApi } from "../../../api/skills.api";
import { authApi } from "../../../api/auth.api";
import { completedPages } from "../onboarding-progress";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { ApiError, apiError } from "../../../api/client";
import { usePreferences } from "../../../stores/preferences";
import { Alert, Button, Dialog, Select } from "../../../components/ui/primitives";
import { RegistrationError } from "../../auth/RegistrationError";
import {
  aboutDefaults,
  aboutSchema,
  validIdentityExpiry,
  type AboutValues,
} from "../../../schemas/about-you.schema";
import { allowsNumericInput } from "../../../utils/numeric-input";
import {
  referenceDataApi,
  workerReferenceApi,
} from "../../../api/reference-data.api";
import { AboutYouFields } from "./AboutYouFields";
import { HealthReportUpload, validReportFile } from "./HealthReportUpload";
import {
  aboutValues,
  loadAbout,
  saveAbout,
  healthReportType,
  returnedDocumentNumber,
  type AboutSnapshot,
  type ReportDraft,
  type ReportKind,
} from "./about-you.service";
import { useStepDraft } from "../stepDraft";
import { session } from "../../../stores/session";
import type {
  DocumentType,
  Identity,
  WorkerDocument,
} from "../../../types/worker";
import type { MessageKey } from "../../../i18n/messages";

// For masked-only responses, reuse the number entered for this revision during this session.
let enteredIdentity:
  { id: string; version: number; number: string } | undefined;
session.subscribe(() => {
  if (session.get().kind !== "access") enteredIdentity = undefined;
});

function enteredNumber(identity: Identity | null | undefined) {
  const returned = returnedDocumentNumber(identity);
  if (returned) return returned;
  return enteredIdentity &&
    identity &&
    enteredIdentity.id === identity.id &&
    enteredIdentity.version === identity.row_version
    ? enteredIdentity.number
    : "";
}

function identityChanged(
  value: AboutValues,
  identity: Identity | null | undefined,
) {
  const type =
    value.identityType === "nationalId" ? "national_id" : value.identityType;
  return (
    !identity ||
    type !== identity.identity_type ||
    (value.idNumber !== "" && value.idNumber !== enteredNumber(identity))
  );
}

export function AboutYouEditor() {
  type Draft = {
    firstEducationLevel?: string;
    fields: Partial<AboutValues>;
    reports: Partial<Record<ReportKind, ReportDraft>>;
  };
  const cache = useStepDraft<Draft>("personal");
  const edits = useRef<Draft>({ fields: {}, reports: {} });
  const { t, locale } = usePreferences();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [educationLevel, setEducationLevel] = useState("");
  const [snapshot, setSnapshot] = useState<AboutSnapshot>();
  const saved = useRef<AboutSnapshot | undefined>(undefined);
  const uploaded = useRef(new Map<File, Map<string, WorkerDocument>>());
  const [reports, setReports] = useState<Record<ReportKind, ReportDraft>>({
    disability: { documentId: "", expiresOn: "" },
    chronic: { documentId: "", expiresOn: "" },
  });
  const [reportErrors, setReportErrors] = useState<
    Partial<Record<ReportKind, string>>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [reconcile, setReconcile] = useState(false);
  const [reloadDialog, setReloadDialog] = useState(false);
  const [success, setSuccess] = useState(false);
  const [stage, setStage] = useState<MessageKey>("savingPersonal");
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const lock = useRef(false);
  const mounted = useRef(true);
  const form = useForm<AboutValues>({
    defaultValues: aboutDefaults,
    resolver: zodResolver(
      aboutSchema(t, (value) =>
        identityChanged(value, saved.current?.identity),
      ),
    ),
  });
  const values = form.watch();
  const levels = useQuery({
    queryKey: ["worker-reference", "personal-education-levels"],
    queryFn: skillsApi.levels,
    enabled: !!snapshot && !snapshot.educations.length,
  });
  const catalogue = useQuery({
    queryKey: ["worker-reference", "identity"],
    enabled: true,
    queryFn: ({ signal }) => workerReferenceApi.identityTypes(signal),
  });
  const countries = useQuery({
    queryKey: ["reference-data", "countries"],
    enabled: true,
    queryFn: ({ signal }) => referenceDataApi.countries(signal),
    staleTime: 300000,
  });
  const sa = countries.data?.countries.find((c) => c.iso2 === "SA")?.id;
  const group =
    values.nationality === sa
      ? "citizen"
      : values.residence === sa
        ? "resident"
        : "international";
  const available = (catalogue.data ?? []).filter(
    (r) => r.applies_to === "any" || r.applies_to === group,
  );
  const identityCode =
    values.identityType === "nationalId" ? "national_id" : values.identityType;
  const rule = available.find((r) => r.code === identityCode);
  const historical =
    snapshot?.identity?.identity_type === identityCode &&
    !catalogue.data?.some((r) => r.code === identityCode) &&
    values.nationality === snapshot?.worker?.nationality_country_id &&
    values.residence === snapshot?.worker?.residence_country_id;
  const identityOptions = available.map((r) => ({
    value: r.code === "national_id" ? "nationalId" : r.code,
    label: (locale === "ar" && r.name_ar) || r.name_en,
  }));
  if (historical && snapshot?.identity)
    identityOptions.push({
      value: values.identityType as "nationalId" | "iqama" | "passport",
      label:
        (locale === "ar" && snapshot.identity.identity_type_name_ar) ||
        snapshot.identity.identity_type_name_en,
    });
  const checkpoint = useCallback((next: AboutSnapshot) => {
    saved.current = next;
    if (mounted.current) setSnapshot(next);
  }, []);
  const includeReportType = useCallback(
    (type: DocumentType) => {
      const current = saved.current;
      if (!current) return;
      checkpoint({
        ...current,
        types: [...current.types.filter((item) => item.id !== type.id), type],
      });
    },
    [checkpoint],
  );
  const hydrate = (next: AboutSnapshot) => {
    checkpoint(next);
    form.reset({
      ...aboutValues(next),
      idNumber: enteredNumber(next.identity),
      ...edits.current.fields,
    });
    setReportErrors({});
    uploaded.current.clear();
    setReports({
      disability: {
        documentId: next.health?.disability_report_document_id || "",
        expiresOn: "",
      },
      chronic: {
        documentId: next.health?.chronic_condition_report_document_id || "",
        expiresOn: "",
      },
      ...edits.current.reports,
    });
  };
  async function reload() {
    if (lock.current) return;
    lock.current = true;
    setLoading(true);
    setError(null);
    try {
      const [next, draft] = await Promise.all([loadAbout(), cache.read()]);
      if (mounted.current) {
        edits.current = draft ?? { fields: {}, reports: {} };
        setEducationLevel(next.educations.length ? "" : draft?.firstEducationLevel ?? "");
        hydrate(next);
        setReconcile(false);
      }
    } catch (problem) {
      if (mounted.current) setError(apiError(problem));
    } finally {
      lock.current = false;
      if (mounted.current) setLoading(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      uploaded.current.clear();
    };
  }, []);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  const mutation = useMutation({
    mutationFn: async (input: AboutValues) => {
      if (!saved.current) throw new ApiError("about_not_loaded");
      return saveAbout(
        input,
        saved.current,
        reports,
        identityChanged(input, saved.current.identity),
        uploaded.current,
        (next) => {
          if (next.identity && next.identity !== saved.current?.identity) {
            const number =
              input.idNumber || enteredNumber(saved.current?.identity);
            if (number && session.get().kind === "access") {
              enteredIdentity = {
                id: next.identity.id,
                version: next.identity.row_version,
                number,
              };
            }
          }
          if (next.documents !== saved.current?.documents) {
            for (const kind of ["disability", "chronic"] as const) {
              const { file, expiresOn } = reports[kind];
              const type = healthReportType(next, kind);
              const document =
                file &&
                type &&
                uploaded.current.get(file)?.get(type.id + ":" + expiresOn);
              if (document) {
                const report = { documentId: document.id, expiresOn };
                edits.current.reports[kind] = report;
                setReports((current) => ({ ...current, [kind]: report }));
                cache.write(edits.current);
              }
            }
          }
          checkpoint(next);
        },
        setStage,
        educationLevel || undefined,
      );
    },
    retry: false,
    gcTime: 0,
  });
  const cooldown = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const busy = mutation.isPending || loading;
  function set(name: string, value: string) {
    if (!(name in aboutDefaults)) return;
    if (
      ["height", "weight"].includes(name) &&
      !allowsNumericInput(value, false)
    )
      return;
    edits.current.fields[name as keyof AboutValues] = value;
    cache.write(edits.current);
    form.setValue(name as keyof AboutValues, value, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
    setSuccess(false);
    if (name === "disability" || name === "chronic")
      setReportErrors((old) => ({ ...old, [name]: undefined }));
  }
  function focusError() {
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLElement>(
        '[aria-invalid="true"], .field-error',
      );
      field?.scrollIntoView({ block: "center", behavior: "smooth" });
      field?.focus({ preventScroll: true });
    });
  }
  async function submit(input: AboutValues) {
    if (lock.current || reconcile || cooldown || !saved.current) return;
    const issues: Partial<Record<ReportKind, string>> = {};
    for (const kind of ["disability", "chronic"] as const) {
      if (input[kind] !== "yes") continue;
      const draft = reports[kind];
      const type = healthReportType(saved.current, kind);
      const doc = saved.current.documents.find(
        (item) =>
          item.id === draft.documentId && item.document_type_id === type?.id,
      );
      if (!type) issues[kind] = t("reportTypeUnavailable");
      else if (draft.file) {
        if (!validReportFile(draft.file, type))
          issues[kind] = t("reportFileInvalid");
        else if (
          type.requires_expiry &&
          (!z.iso.date().safeParse(draft.expiresOn).success ||
            draft.expiresOn < new Date().toISOString().slice(0, 10))
        )
          issues[kind] = t("reportExpiryRequired");
      } else if (
        !doc ||
        !["uploaded", "pending_review", "accepted"].includes(doc.file_status) ||
        (doc.expires_on &&
          doc.expires_on < new Date().toISOString().slice(0, 10))
      )
        issues[kind] = t("reportRequired");
    }
    setReportErrors(issues);
    if (Object.keys(issues).length) {
      focusError();
      return;
    }
    lock.current = true;
    setError(null);
    setSuccess(false);
    try {
      const result = await mutation.mutateAsync(input);
      await cache.clear();
      edits.current = { fields: {}, reports: {} };
      if (mounted.current) {
        hydrate(result.snapshot);
        setSuccess(true);
        navigate(
          params.get("return") === "review"
            ? "/onboarding/review"
            : "/onboarding/work",
        );
      }
    } catch (problem) {
      const failure = apiError(problem);
      if (mounted.current) {
        setError(failure);
        if (
          (!failure.status && failure.code !== "about_not_complete") ||
          failure.status >= 500 ||
          (failure.status === 409 &&
            failure.code !== "identity_number_conflict") ||
          failure.status === 403
        )
          setReconcile(true);
        if (failure.status === 429) {
          setRetryAt(Date.now() + Math.max(1, failure.retryAfter) * 1000);
          setNow(Date.now());
        }
        const fields: Record<string, keyof AboutValues> = {
          full_name_en: "fullNameEn",
          full_name_ar: "fullNameAr",
          date_of_birth: "birth",
          nationality_country_id: "nationality",
          residence_country_id: "residence",
          region_id: "region",
          city_id: "city",
          gender: "gender",
          height_cm: "height",
          weight_kg: "weight",
          document_number: "idNumber",
          expires_on: "identityExpiry",
          identity_type: "identityType",
          has_disability: "disability",
          has_chronic_condition: "chronic",
        };
        if (failure.code === "identity_number_conflict")
          form.setError("idNumber", { message: t("identityInUse") });
        for (const field of Object.keys(failure.fields))
          if (fields[field])
            form.setError(fields[field], { message: t("checkField") });
        focusError();
      }
    } finally {
      lock.current = false;
      mutation.reset();
    }
  }
  async function continuePersonal() {
    if (lock.current || busy || reconcile || cooldown) return;
    if (
      !catalogue.data ||
      !countries.data ||
      catalogue.isError ||
      countries.isError
    )
      return;
    if (!rule && !historical) {
      form.setError("identityType", { message: t("requiredField") });
      focusError();
      return;
    }
    if (
      rule?.requires_expiry &&
      !validIdentityExpiry(values.identityExpiry, true)
    ) {
      form.setError("identityExpiry", { message: t("expiryDate") });
      focusError();
      return;
    }
    const unchanged =
      !Object.keys(edits.current.fields).length &&
      !Object.keys(edits.current.reports).length;
    if (unchanged && snapshot?.worker && snapshot.identity && snapshot.health) {
      lock.current = true;
      setLoading(true);
      try {
        const progress = await authApi.progress("access");
        if (progress.status === "in_progress" && completedPages(progress)[0]) {
          await cache.clear();
          if (mounted.current)
            navigate(
              params.get("return") === "review"
                ? "/onboarding/review"
                : "/onboarding/work",
            );
          return;
        }
      } catch (problem) {
        if (mounted.current) setError(apiError(problem));
        return;
      } finally {
        lock.current = false;
        if (mounted.current) setLoading(false);
      }
    }
    await form.handleSubmit(submit, focusError)();
  }
  if (!snapshot)
    return loading ? (
      <p role="status">{t("working")}</p>
    ) : (
      <div className="form-stack">
        <RegistrationError error={error} />
        <Button onClick={() => void reload()}>{t("retry")}</Button>
      </div>
    );
  const awaitingReportType = (["disability", "chronic"] as const).some(
    (kind) => values[kind] === "yes" && !healthReportType(snapshot, kind),
  );
  const errors = Object.fromEntries(
    Object.entries(form.formState.errors).map(([key, value]) => [
      key,
      value?.message,
    ]),
  );
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void continuePersonal();
      }}
    >
      <RegistrationError error={error} />
      {error &&
        error.code !== "about_not_complete" &&
        saved.current?.worker && <Alert>{t("aboutPartialSaved")}</Alert>}
      {reconcile && (
        <Alert tone="warning">
          <p>{t("aboutReconcile")}</p>
          <Button variant="secondary" onClick={() => setReloadDialog(true)}>
            {t("reloadSavedDetails")}
          </Button>
        </Alert>
      )}
      <fieldset className="screen-fieldset" disabled={busy || reconcile}>
        {(catalogue.isError || countries.isError) && (
          <p role="alert">
            {t("locationLoadError")}{" "}
            <Button
              type="button"
              onClick={() => {
                void catalogue.refetch();
                void countries.refetch();
              }}
            >
              {t("retry")}
            </Button>
          </p>
        )}
        {(catalogue.isPending || countries.isPending) && (
          <p role="status">{t("working")}</p>
        )}
        <AboutYouFields
          identityOptions={identityOptions}
          expiryRequired={
            rule?.requires_expiry || (historical && !!values.identityExpiry)
          }
          values={values}
          set={set}
          errors={errors}
          savedIdentityNumber={
            (values.identityType === "nationalId"
              ? "national_id"
              : values.identityType) === snapshot.identity?.identity_type
              ? snapshot.identity?.document_number_masked
              : undefined
          }
          renderReport={(kind) => (
            <HealthReportUpload
              kind={kind}
              type={healthReportType(snapshot, kind)}
              onTypeFound={includeReportType}
              documents={snapshot.documents}
              draft={reports[kind]}
              error={reportErrors[kind]}
              onChange={(draft) => {
                edits.current.reports[kind] = draft;
                cache.write(edits.current);
                setReports((old) => ({ ...old, [kind]: draft }));
                setReportErrors((old) => ({ ...old, [kind]: undefined }));
                setSuccess(false);
              }}
            />
          )}
        />
        {!snapshot.educations.length && (
          <>
            <Select required label={t("educationLevel")} value={educationLevel}
              onValueChange={(value) => {
                edits.current.firstEducationLevel = value;
                cache.write(edits.current);
                setEducationLevel(value);
              }}>
              <option value="">{t("select")}</option>
              {levels.data?.education_levels.filter((item) => item.is_active).map((item) =>
                <option key={item.id} value={item.id}>{(locale === "ar" && item.name_ar) || item.name_en}</option>
              )}
            </Select>
            {levels.isError && <Button type="button" onClick={() => void levels.refetch()}>{t("retry")}</Button>}
          </>
        )}
      </fieldset>
      {busy && <p role="status">{t(loading ? "working" : stage)}</p>}
      {success && (
        <Alert tone="success">
          <CheckCircle2 size={20} />
          <p>{t("aboutSaved")}</p>
        </Alert>
      )}
      <div className="step-actions">
        <Button
          type="submit"
          disabled={busy || reconcile || awaitingReportType || cooldown > 0 || (!snapshot.educations.length && !levels.data?.education_levels.some((item) => item.is_active && item.id === educationLevel))}
        >
          {cooldown ? `${t("retry")} (${cooldown}s)` : t("next")}
        </Button>
      </div>
      <Dialog
        open={reloadDialog}
        onClose={() => setReloadDialog(false)}
        title={t("reloadSavedDetails")}
      >
        <p>{t("reloadSavedWarning")}</p>
        <Button
          onClick={() => {
            setReloadDialog(false);
            void cache.clear().then(reload);
          }}
        >
          {t("reloadSavedDetails")}
        </Button>
        <Button variant="secondary" onClick={() => setReloadDialog(false)}>
          {t("cancel")}
        </Button>
      </Dialog>
    </form>
  );
}

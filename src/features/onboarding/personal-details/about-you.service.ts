import { completedPages } from "../onboarding-progress";
import { skillsApi, type Education } from "../../../api/skills.api";
import { workerApi } from "../../../api/worker.api";
import { documentsApi } from "../../../api/documents.api";
import { authApi } from "../../../api/auth.api";
import { ApiError } from "../../../api/client";
import {
  aboutDefaults,
  validDocumentNumber,
  type AboutValues,
} from "../../../schemas/about-you.schema";
import type {
  Worker,
  Identity,
  Health,
  WorkerDocument,
  DocumentType,
  PersonalPayload,
} from "../../../types/worker";

export type ReportKind = "disability" | "chronic";
const reportCodes = {
  disability: "disability_report",
  chronic: "chronic_condition_report",
} as const;
export type AboutSnapshot = {
  educations: Education[];
  worker: Worker | null;
  identity: Identity | null;
  health: Health | null;
  documents: WorkerDocument[];
  types: DocumentType[];
};
export function returnedDocumentNumber(identity?: Identity | null) {
  if (!identity) return "";
  const full = identity.document_number;
  if (full && validDocumentNumber(identity.identity_type, full)) return full;
  return "";
}

export function healthReportType(snapshot: AboutSnapshot, kind: ReportKind) {
  const linkedId =
    kind === "chronic"
      ? snapshot.health?.chronic_condition_report_document_id
      : snapshot.health?.disability_report_document_id;
  const linked =
    linkedId && snapshot.documents.find((doc) => doc.id === linkedId);
  const linkedType =
    linked &&
    snapshot.types.find((type) => type.id === linked.document_type_id);
  if (linkedType) return linkedType;

  return matchReportType(snapshot.types, kind);
}

export function matchReportType(types: DocumentType[], kind: ReportKind) {
  const standard = types.find((type) => type.code === reportCodes[kind]);
  if (standard || kind === "disability") return standard;

  // Codes can be generated from editable catalogue names. Resolve a uniquely
  // identifiable chronic report, retaining the API's file rules and UUID.
  const candidates = types.filter((type) => {
    const text = [type.code, type.name_en, type.name_ar]
      .join(" ")
      .normalize("NFKC")
      .replace(/[\p{M}ـ]/gu, "")
      .replace(/[_-]/g, " ")
      .toLowerCase();
    return (
      (/\bchronic\b/.test(text) || text.includes("مزمن")) &&
      (/\b(reports?|certificates?|documents?)\b/.test(text) ||
        /تقرير|تقارير|شهادة|مستند/.test(text)) &&
      !/disability|إعاقة|اعاقة/.test(text)
    );
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

export type ReportDraft = {
  file?: File;
  documentId: string;
  expiresOn: string;
};
export async function loadAbout(): Promise<AboutSnapshot> {
  const [worker, types] = await Promise.all([
    workerApi.get(),
    documentsApi.types(),
  ]);
  if (!worker)
    return {
      worker,
      identity: null,
      health: null,
      educations: [],
      documents: [],
      types: types.document_types,
    };
  const [identity, health, documents, education] = await Promise.all([
    workerApi.identity(),
    workerApi.health(),
    documentsApi.list(),
    skillsApi.educations(),
  ]);
  return {
    worker,
    identity,
    health,
    documents: documents.documents,
    educations: education.educations,
    types: types.document_types,
  };
}
export function aboutValues(snapshot: AboutSnapshot): AboutValues {
  const { worker: w, identity: i, health: h } = snapshot;
  return {
    ...aboutDefaults,
    ...(w
      ? {
          fullNameEn: w.full_name_en || "",
          fullNameAr: w.full_name_ar || "",
          gender: w.gender.toLowerCase(),
          birth: w.date_of_birth || "",
          height: String(w.height_cm),
          weight: String(w.weight_kg),
          nationality: w.nationality_country_id,
          residence: w.residence_country_id,
          region: w.region_id,
          city: w.city_id,
        }
      : {}),
    ...(i
      ? {
          identityExpiry: i.expires_on || "",
          identityType:
            i.identity_type === "national_id" ? "nationalId" : i.identity_type,
        }
      : {}),
    disability: h ? (h.has_disability ? "yes" : "no") : "",
    chronic: h ? (h.has_chronic_condition ? "yes" : "no") : "",
  };
}
export function personalPayload(v: AboutValues): PersonalPayload {
  return {
    full_name_en: v.fullNameEn.trim(),
    full_name_ar: v.fullNameAr.trim(),
    gender: v.gender === "male" ? "Male" : "Female",
    date_of_birth: v.birth,
    nationality_country_id: v.nationality,
    residence_country_id: v.residence,
    region_id: v.region,
    city_id: v.city,
    height_cm: Number(v.height),
    weight_kg: Number(v.weight),
  };
}
function changed(data: object, current: object | null) {
  return (
    !current ||
    Object.entries(data).some(
      ([key, value]) => Reflect.get(current, key) !== value,
    )
  );
}
/** Checkpoints survive later failures. No automatic retry of writes or ambiguous uploads. */
export async function saveAbout(
  v: AboutValues,
  initial: AboutSnapshot,
  reports: Record<ReportKind, ReportDraft>,
  editIdentity: boolean,
  uploaded: Map<File, Map<string, WorkerDocument>>,
  checkpoint: (snapshot: AboutSnapshot) => void,
  stage: (
    step:
      "savingPersonal" | "savingIdentity" | "savingReports" | "savingHealth",
  ) => void,
  firstEducationLevel?: string,
) {
  let snapshot = initial;
  const remember = (changes: Partial<AboutSnapshot>) => {
    snapshot = { ...snapshot, ...changes };
    checkpoint(snapshot);
  };
  const payload = personalPayload(v);
  const nationalityChanged =
    snapshot.worker?.nationality_country_id !== payload.nationality_country_id;
  if (changed(payload, snapshot.worker)) {
    stage("savingPersonal");
    remember({
      worker: await workerApi.save(payload, snapshot.worker?.row_version),
    });
  }
  const expiryChanged =
    (v.identityExpiry || null) !== (snapshot.identity?.expires_on ?? null);
  if (
    !snapshot.identity ||
    editIdentity ||
    nationalityChanged ||
    expiryChanged
  ) {
    stage("savingIdentity");
    remember({
      identity: await workerApi.saveIdentity(
        {
          identity_type:
            v.identityType === "nationalId"
              ? "national_id"
              : (v.identityType as "iqama" | "passport"),
          ...(expiryChanged ? { expires_on: v.identityExpiry || null } : {}),
          ...(!snapshot.identity || editIdentity
            ? { document_number: v.idNumber }
            : {}),
        },
        snapshot.identity?.row_version,
      ),
    });
  }
  const ids: Record<ReportKind, string | null> = {
    disability: null,
    chronic: null,
  };
  for (const kind of ["disability", "chronic"] as const) {
    if (v[kind] !== "yes") continue;
    const draft = reports[kind];
    const type = healthReportType(snapshot, kind);
    if (!type) throw new ApiError("report_type_unavailable");
    if (draft.file) {
      stage("savingReports");
      const uploadKey = `${type.id}:${draft.expiresOn}`;
      let doc = uploaded.get(draft.file)?.get(uploadKey);
      if (!doc) {
        doc = await documentsApi.upload(
          type.id,
          draft.file,
          draft.expiresOn || undefined,
        );
        const versions =
          uploaded.get(draft.file) || new Map<string, WorkerDocument>();
        versions.set(uploadKey, doc);
        uploaded.set(draft.file, versions);
        remember({ documents: [...snapshot.documents, doc] });
      }
      ids[kind] = doc.id;
    } else {
      const doc = snapshot.documents.find(
        (item) =>
          item.id === draft.documentId && item.document_type_id === type.id,
      );
      if (!doc) throw new ApiError("report_required");
      ids[kind] = doc.id;
    }
  }
  const health = {
    has_disability: v.disability === "yes",
    has_chronic_condition: v.chronic === "yes",
    disability_report_document_id: ids.disability,
    chronic_condition_report_document_id: ids.chronic,
  };
  if (changed(health, snapshot.health)) {
    stage("savingHealth");
    remember({
      health: await workerApi.saveHealth(health, snapshot.health?.row_version),
    });
  }
  if (firstEducationLevel && !snapshot.educations.length) {
    const education = await skillsApi.saveEducation(firstEducationLevel);
    remember({ educations: [education] });
  }
  const progress = firstEducationLevel
    ? await skillsApi.completeEducation()
    : await authApi.progress("access");
  if (progress.status !== "in_progress" || !completedPages(progress)[0])
    throw new ApiError("about_not_complete");
  return { snapshot, progress };
}

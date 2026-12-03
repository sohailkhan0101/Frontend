import { skillsApi } from "../../../api/skills.api";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workerApi } from "../../../api/worker.api";
import { documentsApi } from "../../../api/documents.api";
import { authApi } from "../../../api/auth.api";
import { ApiError } from "../../../api/client";
import {
  aboutSchema,
  aboutDefaults,
  validIdentityExpiry,
} from "../../../schemas/about-you.schema";
import { latestAdultBirthDate } from "../../../utils/birth-date";
import { allowsNumericInput } from "../../../utils/numeric-input";
import {
  aboutValues,
  healthReportType,
  returnedDocumentNumber,
  loadAbout,
  personalPayload,
  saveAbout,
  type AboutSnapshot,
  type ReportDraft,
} from "./about-you.service";
import type {
  Worker,
  Identity,
  Health,
  WorkerDocument,
} from "../../../types/worker";
import type { Progress } from "../../../types/auth";

const id = "a0af8f41-c6c3-4b28-b357-a1c0bd54c317";
const values = {
  ...aboutDefaults,
  fullNameEn: "Test Person",
  fullNameAr: "شخص تجريبي",
  birth: "1990-01-01",
  gender: "male",
  height: "170.5",
  weight: "65",
  nationality: id,
  residence: id,
  region: id,
  city: id,
  idNumber: "1234567890",
  disability: "no",
  chronic: "no",
};
const worker: Worker = {
  ...personalPayload(values),
  id,
  row_version: 2,
  profile_status: "onboarding",
};
const identity: Identity = {
  id,
  row_version: 3,
  identity_type: "national_id",
  identity_type_name_en: "National ID",
  identity_type_name_ar: null,
  document_number_masked: "****7890",
};
const health: Health = {
  id,
  row_version: 4,
  has_disability: false,
  has_chronic_condition: false,
  disability_report_document_id: null,
  chronic_condition_report_document_id: null,
};
const reportType = {
  id,
  code: "disability_report",
  name_en: "Report",
  name_ar: null,
  allowed_mime_types: ["application/pdf"],
  max_size_bytes: 10000,
  requires_expiry: false,
};
const doc: WorkerDocument = {
  id,
  document_type_id: id,
  file_status: "uploaded",
  original_filename: "test.pdf",
  mime_type: "application/pdf",
  size_bytes: 4,
  uploaded_at: "2026-01-01T00:00:00Z",
  row_version: 1,
  issued_on: null,
  expires_on: null,
};
const progress: Progress = {
  session_id: id,
  status: "in_progress",
  current_step: "work_role",
  email: "test@example.com",
  phone_e164: null,
  email_verified: true,
  phone_verified: true,
  verification_complete: true,
  submitted_at: null,
  steps: [
    {
      code: "personal_details",
      name: "Personal",
      order: 3,
      is_required: true,
      status: "completed",
    },
  ],
};
const empty: AboutSnapshot = {
  educations: [],
  worker: null,
  identity: null,
  health: null,
  documents: [],
  types: [reportType],
};
const reportDraft: ReportDraft = { documentId: "", expiresOn: "" };
afterEach(() => vi.restoreAllMocks());

describe("About you frontend rules", () => {
  it("requires names, birth, location, identity and both health answers", () => {
    const schema = aboutSchema((key) => key, true);
    expect(schema.safeParse(values).success).toBe(true);
    for (const key of Object.keys(values).filter(
      (key) => key !== "identityExpiry",
    ))
      expect(schema.safeParse({ ...values, [key]: "" }).success, key).toBe(
        false,
      );
    expect(schema.safeParse({ ...values, birth: "1990-02-30" }).success).toBe(
      false,
    );
    expect(schema.safeParse({ ...values, idNumber: "****7890" }).success).toBe(
      false,
    );
    expect(
      aboutSchema((key) => key, false).safeParse({ ...values, idNumber: "" })
        .success,
    ).toBe(true);
  });
  it("accepts the eighteenth birthday and rejects a date one day later", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2026, 10, 29, 12));
      const schema = aboutSchema((key) => key, true);
      expect(schema.safeParse({ ...values, birth: "2008-11-29" }).success).toBe(
        true,
      );
      const underage = schema.safeParse({ ...values, birth: "2008-11-30" });
      expect(underage.error?.issues[0]?.message).toBe("minimumAge");
      expect(latestAdultBirthDate(new Date(2024, 1, 29))).toBe("2006-02-28");
    } finally {
      vi.useRealTimers();
    }
  });
  it("rejects zero, negative, out-of-range and over-precise measurements", () => {
    for (const height of ["0", "-1", "49.99", "251", "170.123", "1e2"])
      expect(
        aboutSchema((key) => key, true).safeParse({ ...values, height })
          .success,
      ).toBe(false);
    for (const weight of ["0", "-1", "19", "301", "65.123"])
      expect(
        aboutSchema((key) => key, true).safeParse({ ...values, weight })
          .success,
      ).toBe(false);
    expect(allowsNumericInput("-2", true)).toBe(false);
    expect(allowsNumericInput("0", false)).toBe(false);
    expect(allowsNumericInput("0", true)).toBe(true);
    expect(allowsNumericInput("", false)).toBe(true);
  });
  it("never hydrates the identity input with the server mask", () => {
    expect(aboutValues({ ...empty, worker, identity, health }).idNumber).toBe(
      "",
    );
  });
});

describe("About you ordered saves", () => {
  it("creates personal, identity and health before checking progress", async () => {
    const order: string[] = [];
    vi.spyOn(workerApi, "save").mockImplementation(async () => {
      order.push("personal");
      return worker;
    });
    vi.spyOn(workerApi, "saveIdentity").mockImplementation(async () => {
      order.push("identity");
      return identity;
    });
    vi.spyOn(workerApi, "saveHealth").mockImplementation(async () => {
      order.push("health");
      return health;
    });
    vi.spyOn(authApi, "progress").mockImplementation(async () => {
      order.push("progress");
      return progress;
    });
    await saveAbout(
      values,
      empty,
      { disability: reportDraft, chronic: reportDraft },
      false,
      new Map(),
      () => {},
      () => {},
    );
    expect(order).toEqual(["personal", "identity", "health", "progress"]);
    expect(workerApi.saveHealth).toHaveBeenCalledWith(
      expect.objectContaining({
        has_disability: false,
        disability_report_document_id: null,
      }),
      undefined,
    );
  });
  it("keeps the first education row when its completion request needs a retry", async () => {
    let snapshot: AboutSnapshot = { ...empty, worker, identity, health };
    const create = vi.spyOn(skillsApi, "saveEducation").mockResolvedValue({
      id: "row", education_level_id: "level", row_version: 1,
      specialization: null, institution_name: null, completion_year: null,
      country_id: null, certificate_document_id: null,
    });
    vi.spyOn(skillsApi, "completeEducation").mockRejectedValueOnce(new Error("interrupted")).mockResolvedValue(progress);
    const save = () => saveAbout({ ...values, idNumber: "" }, snapshot,
      {disability: reportDraft, chronic: reportDraft}, false, new Map(),
      (next) => { snapshot = next; }, () => {}, "level");
    await expect(save()).rejects.toThrow("interrupted");
    await save();
    expect(create).toHaveBeenCalledTimes(1);
    expect(snapshot.educations[0].id).toBe("row");
  });
  it("retains successful stages and reuses an upload after health save fails", async () => {
    vi.spyOn(workerApi, "save").mockResolvedValue(worker);
    vi.spyOn(workerApi, "saveIdentity").mockResolvedValue(identity);
    vi.spyOn(documentsApi, "upload").mockResolvedValue(doc);
    vi.spyOn(workerApi, "saveHealth")
      .mockRejectedValueOnce(new ApiError("invalid_health_declaration", 422))
      .mockResolvedValue({
        ...health,
        has_disability: true,
        disability_report_document_id: id,
      });
    vi.spyOn(authApi, "progress").mockResolvedValue(progress);
    const draft = {
      disability: {
        ...reportDraft,
        file: new File(["test"], "test.pdf", { type: "application/pdf" }),
      },
      chronic: reportDraft,
    };
    const uploads = new Map<File, Map<string, WorkerDocument>>();
    let checkpoint = empty;
    const remember = (next: AboutSnapshot) => {
      checkpoint = next;
    };
    await expect(
      saveAbout(
        { ...values, disability: "yes" },
        checkpoint,
        draft,
        false,
        uploads,
        remember,
        () => {},
      ),
    ).rejects.toMatchObject({ status: 422 });
    expect(checkpoint.identity).toEqual(identity);
    expect(checkpoint.documents).toEqual([doc]);
    await saveAbout(
      { ...values, disability: "yes" },
      checkpoint,
      draft,
      false,
      uploads,
      remember,
      () => {},
    );
    expect(workerApi.save).toHaveBeenCalledTimes(1);
    expect(workerApi.saveIdentity).toHaveBeenCalledTimes(1);
    expect(documentsApi.upload).toHaveBeenCalledTimes(1);
  });
  it("patches existing rows with their versions and omits unchanged masked identity", async () => {
    vi.spyOn(workerApi, "save").mockResolvedValue({
      ...worker,
      weight_kg: 66,
      row_version: 3,
    });
    vi.spyOn(workerApi, "saveIdentity");
    vi.spyOn(workerApi, "saveHealth");
    vi.spyOn(authApi, "progress").mockResolvedValue(progress);
    await saveAbout(
      { ...values, weight: "66", idNumber: "" },
      { ...empty, worker, identity, health },
      { disability: reportDraft, chronic: reportDraft },
      false,
      new Map(),
      () => {},
      () => {},
    );
    expect(workerApi.save).toHaveBeenCalledWith(
      expect.objectContaining({ weight_kg: 66 }),
      2,
    );
    expect(workerApi.saveIdentity).not.toHaveBeenCalled();
    expect(workerApi.saveHealth).not.toHaveBeenCalled();
  });
  it("does not report success when onboarding has not completed the page", async () => {
    vi.spyOn(authApi, "progress").mockResolvedValue({
      ...progress,
      current_step: "personal_details",
      steps: [],
    });
    await expect(
      saveAbout(
        values,
        { ...empty, worker, identity, health },
        { disability: reportDraft, chronic: reportDraft },
        false,
        new Map(),
        () => {},
        () => {},
      ),
    ).rejects.toMatchObject({ code: "about_not_complete" });
  });
  it("does not load dependent records before a worker exists", async () => {
    vi.spyOn(workerApi, "get").mockResolvedValue(null);
    vi.spyOn(documentsApi, "types").mockResolvedValue({
      document_types: [reportType],
    });
    vi.spyOn(workerApi, "identity");
    expect(await loadAbout()).toEqual(empty);
    expect(workerApi.identity).not.toHaveBeenCalled();
  });
});

describe("saved identity and chronic report catalogue responses", () => {
  it("prefills only a complete document number explicitly provided for the worker", () => {
    expect(returnedDocumentNumber(identity)).toBe("");
    expect(
      returnedDocumentNumber({ ...identity, document_number: "****7890" }),
    ).toBe("");
    expect(
      returnedDocumentNumber({ ...identity, document_number: "1234567890" }),
    ).toBe("1234567890");
    expect(
      returnedDocumentNumber({
        ...identity,
        identity_type: "passport",
        document_number: "P0123456",
      }),
    ).toBe("P0123456");
  });

  const chronicType = {
    ...reportType,
    id: "dad62790-b25a-4f28-9a01-8fa29a831b39",
    code: "chronic_disease_report",
    name_en: "Chronic disease report",
  };
  it("uses the catalogue's type ID for upload and the uploaded document ID for the chronic declaration", async () => {
    const file = new File(["test"], "health.pdf", { type: "application/pdf" });
    vi.spyOn(documentsApi, "upload").mockResolvedValue({
      ...doc,
      document_type_id: chronicType.id,
    });
    vi.spyOn(workerApi, "saveHealth").mockResolvedValue({
      ...health,
      has_chronic_condition: true,
      chronic_condition_report_document_id: doc.id,
    });
    vi.spyOn(authApi, "progress").mockResolvedValue(progress);
    await saveAbout(
      { ...values, chronic: "yes" },
      { ...empty, worker, identity, health, types: [reportType, chronicType] },
      { disability: reportDraft, chronic: { ...reportDraft, file } },
      false,
      new Map(),
      () => {},
      () => {},
    );
    expect(documentsApi.upload).toHaveBeenCalledWith(
      chronicType.id,
      file,
      undefined,
    );
    expect(workerApi.saveHealth).toHaveBeenCalledWith(
      expect.objectContaining({
        chronic_condition_report_document_id: doc.id,
        disability_report_document_id: null,
      }),
      health.row_version,
    );
  });

  it("resolves a renamed type by Arabic label or a saved association and leaves ambiguous types unresolved", () => {
    const arabic = {
      ...chronicType,
      code: "upload_12",
      name_en: "Medical document",
      name_ar: "تقرير الأمراض المزمنة",
    };
    expect(
      healthReportType({ ...empty, types: [reportType, arabic] }, "chronic"),
    ).toBe(arabic);
    const renamed = { ...arabic, name_en: "Evidence", name_ar: null };
    expect(
      healthReportType(
        {
          ...empty,
          health: { ...health, chronic_condition_report_document_id: doc.id },
          documents: [{ ...doc, document_type_id: renamed.id }],
          types: [reportType, renamed],
        },
        "chronic",
      ),
    ).toBe(renamed);
    expect(
      healthReportType({ ...empty, types: [reportType] }, "chronic"),
    ).toBeUndefined();
    expect(
      healthReportType(
        { ...empty, types: [arabic, { ...chronicType, id: reportType.id }] },
        "chronic",
      ),
    ).toBeUndefined();
  });
});

it("applies the identity catalogue expiry flag and includes the current day", () => {
  const today = "2026-12-04";
  expect(validIdentityExpiry("", false, today)).toBe(true);
  for (const date of ["", "2026-12-03", "2027-02-30"])
    expect(validIdentityExpiry(date, true, today)).toBe(false);
  expect(validIdentityExpiry(today, true, today)).toBe(true);
});

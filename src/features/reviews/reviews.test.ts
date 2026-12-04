import { it, expect, afterEach } from "vitest";
import { snapshot } from "./snapshot";
import { skillsApi } from "../../api/skills.api";
import { reviewCorrections, reviewChanges, reviewsApi } from "./data";
import { session } from "../../stores/session";
import { http } from "../../api/client";
const adapter = http.defaults.adapter;
afterEach(() => {
  session.clear();
  http.defaults.adapter = adapter;
});
it("keeps identity evidence bound to its submitted document while other profile fields remain independent", () => {
  const fields = snapshot(
    {
      personal: { full_name_en: "Ahmed Hasan" },
      identity_document: {
        expiry_date: "2030-02-01",
        document_id: "worker-document",
      },
    },
    false,
  );
  expect(
    fields.find((f) => f.key === "personal.full_name_en")?.target,
  ).toBeUndefined();
  expect(
    fields.find((f) => f.key === "identity_document.document_id"),
  ).toMatchObject({
    target: "worker-document",
    file: { id: "worker-document" },
  });
});
it("resolves submitted option labels and retains questionnaire differences and instructions", () => {
  const fields = snapshot(
    {
      forms: [
        {
          id: "saved-form",
          blueprint: {
            title_ar: "التوفر",
            questions: [
              {
                question_key: "weekends",
                text_ar: "هل أنت متاح؟",
                options: [
                  { option_key: "choice", value_code: "yes", label_ar: "نعم" },
                ],
              },
            ],
          },
          answers: { weekends: ["choice"] },
        },
      ],
    },
    true,
  );
  expect(fields).toHaveLength(1);
  expect(fields[0]).toMatchObject({
    group: "التوفر",
    title: "هل أنت متاح؟",
    value: "نعم",
  });
  const roleChange = {
    path: ["role", "experience_years"],
    before: 1,
    after: 2,
  };
  expect(
    reviewChanges([
      roleChange,
      { path: ["forms", "weekends"], before: [], after: ["choice"] },
    ]),
  ).toEqual([
    roleChange,
    { path: ["forms", "weekends"], before: [], after: ["choice"] },
  ]);
  const roleCorrection = {
    field_key: "experience_years",
    instruction: "Check the year",
  };
  expect(
    reviewCorrections([
      roleCorrection,
      { field_key: "forms", instruction: "Check availability" },
      { field_key: "forms.question.weekends", instruction: "Check weekends" },
    ]),
  ).toHaveLength(3);
});
it("sends only the inspected revision and selected corrections", async () => {
  session.set("access", "test", 3600);
  http.defaults.adapter = async (config) => {
    expect(config.url).toBe("/admin/reviews/request/request-changes");
    expect(config.method).toBe("post");
    expect(JSON.parse(config.data)).toEqual({
      row_version: 4,
      submission_id: "version",
      corrections: [
        {
          field_key: "identity_document.document_id",
          instruction: "Replace the copy.",
          target_record_id: "doc",
        },
      ],
    });
    return {
      config,
      status: 200,
      statusText: "OK",
      headers: {},
      data: {
        id: "request",
        worker_profile_id: "worker",
        review_scope: "profile",
        request_reason: "initial_submission",
        status: "changes_requested",
        submitted_at: "2026-11-29T08:30:00Z",
        row_version: 5,
      },
    };
  };
  await reviewsApi.decide(
    "request",
    "request-changes",
    { row_version: 4, submission_id: "version" },
    [
      {
        field_key: "identity_document.document_id",
        instruction: "Replace the copy.",
        target_record_id: "doc",
      },
    ],
  );
});

it("shows submitted country, region and city labels separately and only includes supplied identity dates", () => {
  const data = {
    personal_details: {
      nationality_country_id: "a",
      nationality_country: { name_en: "Egypt", name_ar: "مصر" },
      residence_country_id: "b",
      region_id: "c",
      city_id: "d",
    },
    identity_document: { identity_type: "passport", expires_on: null },
    educations: [{ education_level: { name_en: "Bachelor’s degree" } }],
    forms: [],
  };
  const fields = snapshot(data, false, {
    b: "Saudi Arabia",
    c: "Makkah",
    d: "Jeddah",
  });
  expect(fields.map((f) => f.value)).toEqual([
    "Egypt",
    "Saudi Arabia",
    "Makkah",
    "Jeddah",
    "Passport",
    "Bachelor’s degree",
  ]);
  expect(
    snapshot({ identity_document: { expires_on: "2030-04-15" } }, false)[0],
  ).toMatchObject({ title: "Expiry date", value: "2030-04-15" });
});

it("shows the submitted role and experience without adding unanswered blueprint questions", () => {
  const fields = snapshot(
    {
      role: { name_en: "Event Usher", experience_years: 3 },
      forms: [
        {
          blueprint: {
            questions: [
              { question_key: "weekends", text_en: "Weekend availability" },
            ],
          },
          answers: {},
        },
      ],
    },
    false,
  );
  expect(fields.map((field) => field.value)).toEqual(["Event Usher", "3"]);
});

it("targets the education record for both a year and its certificate regardless of list order", () => {
  const rows = [
    {
      id: "first",
      institution_name: "King Saud University",
      completion_year: 2021,
      certificate_document_id: "first-file",
    },
    {
      id: "second",
      institution_name: "Riyadh Technical College",
      completion_year: 2024,
      certificate_document_id: "second-file",
    },
  ];
  for (const educations of [rows, [...rows].reverse()]) {
    const fields = snapshot({ educations }, false);
    const record = fields.filter((field) => field.target === "second");
    expect(
      record.find((field) => field.educationKey === "completion_year")?.value,
    ).toBe("2024");
    expect(
      record.find((field) => field.educationKey === "certificate_document_id")
        ?.file?.id,
    ).toBe("second-file");
    expect(
      record.every((field) => field.group.includes("Riyadh Technical College")),
    ).toBe(true);
  }
});

it("writes only the corrected education input using the saved record ID and row version", async () => {
  const row = {
    id: "bff0a6fd-3d83-4087-9305-c760f4fb7422",
    education_level_id: "2ffa4157-05a4-43eb-ae4a-a6a2f3ff7b20",
    row_version: 3,
    completion_year: 2024,
    country_id: null,
    institution_name: "Riyadh Technical College",
    specialization: null,
    certificate_document_id: "b2735995-57ab-4df8-b1e5-43c01cebc63c",
  };
  session.set("access", "test", 3600);
  http.defaults.adapter = async (config) => {
    expect(config.method).toBe("patch");
    expect(config.url).toBe("/workers/me/educations/" + row.id);
    expect(JSON.parse(config.data)).toEqual({
      row_version: 3,
      completion_year: 2023,
    });
    return {
      config,
      headers: {},
      status: 200,
      statusText: "OK",
      data: { ...row, completion_year: 2023, row_version: 4 },
    };
  };
  expect(
    (await skillsApi.updateEducation(row, { completion_year: 2023 }))
      .row_version,
  ).toBe(4);
});

it("matches education differences to stable record IDs after reordering", () => {
  const data = {
    educations: [
      { id: "degree", specialization: "Broadcast production" },
      { id: "diploma", completion_year: 2020 },
    ],
  };
  expect(
    snapshot(data, false).find((field) =>
      field.changePaths.includes("educations.diploma.completion_year"),
    )?.target,
  ).toBe("diploma");
});

it("binds questionnaire evidence to the submitted response and keeps zero and false answers", () => {
  const forms = [
    {
      id: "attachment",
      response_id: "historic",
      blueprint: {
        questions: [
          { question_key: "n", text_en: "Count" },
          { question_key: "ok", text_en: "Available" },
          { question_key: "proof", text_en: "Evidence", question_type: "file" },
        ],
      },
      answers: { n: 0, ok: false, proof: ["doc"] },
      files: { doc: { original_filename: "Credit.pdf" } },
    },
  ];
  const fields = snapshot({ forms }, false);
  expect(fields.map((f) => f.value)).toEqual(["0", "No", "Credit.pdf"]);
  expect(fields[2]).toMatchObject({
    file: { id: "doc", responseId: "historic" },
    changePaths: ["forms.attachment.answers.proof"],
  });
});

import { it, expect, afterEach } from "vitest";
import { snapshot } from "./snapshot";
import { reviewsApi } from "./data";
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
it("renders pinned bilingual question and option labels and names the same field for differences", () => {
  const [f] = snapshot(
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
  expect(f).toMatchObject({
    title: "هل أنت متاح؟",
    value: "نعم",
    group: "التوفر",
    key: "forms.saved-form.answers.weekends",
  });
  expect(f.changePaths).toContain("forms.weekends");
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

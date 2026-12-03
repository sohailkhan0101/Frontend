import { expect, it } from "vitest";
import { canonicalChoices, changedFields, writable } from "./keys";
import { masterResources } from "./api";

it.each([
  ["languages", "it", "Italian"],
  ["currencies", "USD", "US Dollar"],
  ["identity-document-types", "passport", "Passport"],
] as const)("resolves %s from catalogue labels", (resource, key, en) => {
  expect(canonicalChoices(resource)).toContainEqual(
    expect.objectContaining({ key, en, ar: expect.any(String) }),
  );
});

it.each(masterResources)(
  "omits immutable and server-owned fields from %s edits",
  (resource) => {
    const row = {
      id: "existing",
      row_version: 3,
      code: "existing",
      iso_code: "it",
      name_en: "Saved",
      name_ar: "محفوظ",
      sort_order: 4,
      minor_unit_digits: 2,
      max_size_bytes: 921600,
      is_deleted: false,
      is_active: true,
    };
    expect(changedFields(resource, { ...row, name_ar: "جديد" }, row)).toEqual({
      name_ar: "جديد",
    });
    expect(writable(resource, row)).toEqual({
      name_ar: "محفوظ",
      name_en: "Saved",
      is_active: true,
    });
  },
);

it("retains bank and document rules only on their own resources", () => {
  const row = {
    row_version: 0,
    country_id: "country",
    requires_expiry: true,
    allowed_mime_types: ["image/jpeg"],
    applies_to: "resident",
  };
  expect(writable("banks", row)).toEqual({ country_id: "country" });
  expect(writable("identity-document-types", row)).toEqual({
    requires_expiry: true,
    applies_to: "resident",
  });
  expect(writable("document-types", row)).toEqual({
    requires_expiry: true,
    allowed_mime_types: ["image/jpeg"],
  });
});

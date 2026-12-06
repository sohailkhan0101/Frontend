import { beforeEach, describe, expect, it, vi } from "vitest";
import { records, validAmount } from "./data";
import { request } from "../../api/client";
import seed from "../../development/fixtures/staffRecords.json";
import { previewStaffRecords } from "../../development/previewStaffRecords";
vi.mock("../../api/client", async (original) => ({
  ...(await original<typeof import("../../api/client")>()),
  request: vi.fn(),
}));
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  vi.mocked(request).mockClear();
});
describe("Private assessments and external payments", () => {
  it("preserves decimal precision and limits", () => {
    for (const v of ["0.01", "650.00", "9999999999.99"])
      expect(validAmount(v)).toBe(true);
    for (const v of ["0", "0.00", "-2", "1e3", "1.234", "10000000000.01"])
      expect(validAmount(v)).toBe(false);
  });
  it("uses assignment for create and rating version for correction", async () => {
    await records.createRating("booking", {
      performance_score: 4,
      behaviour_score: 5,
    });
    await records.editRating("assessment", { row_version: 2, comments: null });
    expect(
      vi.mocked(request).mock.calls.map(([c]) => [c.method, c.url, c.data]),
    ).toEqual([
      [
        "POST",
        "/admin/assignments/booking/ratings",
        { performance_score: 4, behaviour_score: 5 },
      ],
      [
        "PATCH",
        "/admin/ratings/assessment",
        { row_version: 2, comments: null },
      ],
    ]);
  });
  it("preserves historical revision receipts after correction and void", async () => {
    const p = seed.payments[0],
      url = "/admin/finance/payments/" + p.id,
      rev = p.revisions[0];
    const body = {
      ...rev,
      amount: "625.00",
      change_reason: "Matched receipt",
      current_revision_id: rev.id,
    };
    const corrected = await previewStaffRecords({
      method: "POST",
      url: url + "/revisions",
      data: body,
    });
    expect(corrected).toMatchObject({
      amount: "625.00",
      revisions: [
        { attachments: [] },
        { amount: "650.00", attachments: rev.attachments },
      ],
    });
    await expect(
      previewStaffRecords({
        method: "POST",
        url: url + "/revisions",
        data: body,
      }),
    ).rejects.toMatchObject({ status: 409 });
    const detail = await recordsFromPreview(url);
    await previewStaffRecords({
      method: "POST",
      url: url + "/void",
      data: {
        current_revision_id: detail.current_revision_id,
        change_reason: "Duplicate",
      },
    });
    expect(
      await previewStaffRecords({
        url: "/admin/finance/payments",
        params: { page_size: 2 },
      }),
    ).toMatchObject({
      pagination: { total_items: 3, total_pages: 2 },
      totals: expect.arrayContaining([
        { currency_code: "SAR", total_amount: "115.00", payment_count: 1 },
        { currency_code: "USD", total_amount: "40.00", payment_count: 1 },
      ]),
    });
  });
  it("corrects only the author's assessment against the current version", async () => {
    const [other, , mine] = seed.ratings;
    const patch = (id: string) =>
      previewStaffRecords({
        method: "PATCH",
        url: "/admin/ratings/" + id,
        data: { row_version: 1, comments: null },
      });
    await expect(patch(other.id)).rejects.toMatchObject({ status: 403 });
    await expect(patch(mine.id)).resolves.toMatchObject({
      row_version: 2,
      comments: null,
    });
    await expect(patch(mine.id)).rejects.toMatchObject({ status: 409 });
  });
  it("uses authenticated revision-specific binary endpoints and unpaginated export", async () => {
    await records.file("payment", "revision", "receipt", true);
    await records.export({ status: "recorded" }, "xlsx");
    expect(
      vi
        .mocked(request)
        .mock.calls.map(([c, , auth]) => [
          c.url,
          c.params,
          c.responseType,
          auth,
        ]),
    ).toEqual([
      [
        "/admin/finance/payments/payment/revisions/revision/receipts/receipt",
        { preview: true },
        "blob",
        "access",
      ],
      [
        "/admin/finance/payments/export",
        { status: "recorded", format: "xlsx" },
        "blob",
        "access",
      ],
    ]);
  });
});
async function recordsFromPreview(url: string) {
  const { payment } = await import("./data");
  return payment.parse(await previewStaffRecords({ url }));
}

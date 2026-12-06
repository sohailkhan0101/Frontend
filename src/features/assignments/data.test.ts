import { beforeEach, expect, it, vi } from "vitest";
import { operations, impact } from "./data";
import seed from "../../development/fixtures/operations.json";
vi.mock("../../app/guestPreview", () => ({ guestPreview: true }));
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  });
});
const event = seed.roster.event_id,
  id = seed.booking.assignment_id;
const job = async () => (await operations.roster(event)).jobs[0];
it("preserves confirmed dates through proposal and decline, applies acceptance, then releases just one date", async () => {
  const initial = await job(),
    dates = initial.occurrences.map((o) => o.job_shift_occurrence_id),
    desired = dates.slice(1);
  for (const outcome of ["declined", "accepted"] as const) {
    const j = await job();
    const receipt = await operations.propose(id, {
      row_version: j.workers[0].row_version,
      contact_method: "phone_call",
      occurrence_ids: desired,
    });
    expect(
      (await operations.find(id))?.periods.map((p) => p.occurrence_id),
    ).toEqual(dates.slice(0, 2));
    await operations.respond(id, receipt.confirmation_id, {
      row_version: receipt.row_version,
      status: outcome,
    });
  }
  expect(
    (await operations.find(id))?.periods.map((p) => p.occurrence_id),
  ).toEqual(desired);
  const current = await job();
  await operations.release(
    id,
    current.workers[0].row_version,
    "Travel plans",
    desired[0],
  );
  expect(
    (await operations.find(id))?.periods.map((p) => p.occurrence_id),
  ).toEqual(desired.slice(1));
  expect((await operations.updates(1)).items.length).toBeGreaterThan(1);
});
it("rejects stale impact, deduplicates repeated workers by booking and supports empty cancellation responses", async () => {
  const before = await job();
  expect(impact(before)).toEqual([{ assignment_id: id, row_version: 9 }]);
  await operations.propose(id, {
    row_version: 9,
    occurrence_ids: before.occurrences
      .slice(0, 2)
      .map((o) => o.job_shift_occurrence_id),
    contact_method: "video_call",
  });
  await expect(
    operations.cancel(before, "Programme closed"),
  ).rejects.toMatchObject({ status: 409 });
  await operations.cancel(await job(), "Programme closed");
  expect((await job()).publication_status).toBe("cancelled");
  expect(await operations.find(id)).toBeNull();
  expect((await operations.history(id)).at(-1)?.reason).toBe(
    "Programme closed",
  );
});
it("releases every date of a provisional offer and preserves the confirmed worker", async () => {
  const event = seed.provisional.event_id;
  const before = (await operations.roster(event)).jobs[0],
    hold = before.workers.find((w) => w.status === "pending_confirmation")!;
  await operations.release(
    hold.assignment_id,
    hold.row_version,
    "No transport",
    hold.occurrence_id!,
  );
  const after = (await operations.roster(event)).jobs[0];
  expect(after.pending_slots).toBe(0);
  expect(after.assigned_slots).toBe(1);
  expect(after.available_slots).toBe(2);
});

it("returns a released provisional applicant to M10 and books a reserve only after selection", async () => {
  const { hiring } = await import("../applications/data");
  const before = (await operations.roster(seed.provisional.event_id)).jobs[0];
  const hold = before.workers.find((w) => w.status === "pending_confirmation")!;
  await operations.release(
    hold.assignment_id,
    hold.row_version,
    "Worker unavailable",
    hold.occurrence_id!,
  );
  expect((await hiring.applicant(hold.application_id)).status).toBe(
    "under_review",
  );
  const reserve = (
    await hiring.queue(before.job_id, {
      status: "reserve",
      page: 1,
      page_size: 10,
    })
  ).items[0];
  const dates = [hold.occurrence_id!];
  const proposed = await hiring.decision(reserve.id, "proposals", {
    row_version: reserve.row_version,
    occurrence_ids: dates,
    contact_method: "phone_call",
  });
  expect(
    (await operations.roster(seed.provisional.event_id)).jobs[0].pending_slots,
  ).toBe(1);
  const accepted = await hiring.decision(reserve.id, "confirmation", {
    row_version: proposed.row_version,
    status: "accepted",
  });
  await hiring.decision(reserve.id, "select", {
    row_version: accepted.row_version,
    occurrence_ids: dates,
  });
  const after = (await operations.roster(seed.provisional.event_id)).jobs[0];
  expect(after.assigned_slots).toBe(2);
  expect(after.pending_slots).toBe(0);
});

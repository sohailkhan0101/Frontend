import { expect, it } from "vitest";
import {
  discoverySamples as jobs,
  previewJobs,
  previewRoles,
} from "./previewDiscovery";

it("repeats the three eligible features above all six regular results", () => {
  const { items, featured } = previewJobs(jobs, {}, false);
  expect(items).toHaveLength(6);
  expect(featured.map((j) => j.title_en)).toEqual([
    "Gallery photographer",
    "Visitor welcome desk",
    "Expo overnight sound crew",
  ]);
  expect(items.filter((j) => j.is_featured)).toHaveLength(4);
  expect(previewJobs(jobs, { search: "rehearsal" }, false).featured).toEqual(
    [],
  );
});
it("applies the role context and orders closing deadlines", () => {
  expect(previewJobs(jobs, { view: "recommended" }, false).items).toEqual([]);
  const result = previewJobs(
    jobs,
    { view: "recommended", browse_role_id: previewRoles[0].browse_role_id },
    true,
  );
  expect(result.items[0].role.id).toBe(previewRoles[0].browse_role_id);
  expect(result.items.some((j) => j.role.name_en === "Photographer")).toBe(
    false,
  );
  const deadlines = previewJobs(
    jobs,
    { view: "closing_soon" },
    false,
  ).items.map((j) => Date.parse(j.application_deadline_at!));
  expect(deadlines).toHaveLength(4);
  expect(deadlines).toEqual([...deadlines].sort((a, b) => a - b));
});
it("keeps a city alternative after zero results and combines repeated selections", () => {
  const [gallery, desk] = jobs;
  const filters = { role_id: [gallery.role.id], city_id: [desk.city!.id] };
  const empty = previewJobs(jobs, filters, false);
  expect(empty.items).toEqual([]);
  expect(empty.menus.cities).toEqual([gallery.city]);
  const combined = previewJobs(
    jobs,
    {
      ...filters,
      city_id: [desk.city!.id, gallery.city!.id],
      experience_level_id: [
        desk.experience_level!.id,
        gallery.experience_level!.id,
      ],
    },
    false,
  );
  expect(combined.items).toEqual([gallery]);
});

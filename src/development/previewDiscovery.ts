import type { z } from "zod";
import {
  dimensions,
  publicJobDetail,
  type Dimension,
  type JobFilters,
  type Named,
} from "../api/discovery.api";
import fixture from "./fixtures/discovery.json";

type Job = z.infer<typeof publicJobDetail>;
const fields = {
  role_id: "role",
  category_id: "category",
  industry_id: "industry",
  event_id: "event",
  region_id: "region",
  city_id: "city",
  experience_level_id: "experience_level",
} as const;
const keys = Object.keys(fields) as Dimension[];
export const discoverySamples = fixture.cards.map((card) => {
  const event = fixture.events.find((e) => e.id === card.event.id)!;
  return publicJobDetail.parse({
    ...card,
    country: event.country,
    region: event.region,
    industry: event.industry,
    event_type: event.event_type,
    experience_level: fixture.levels[card.role.name_en === "Usher" ? 0 : 1],
    skills: [],
    shifts: [],
    nationalities: [],
    gender_is_strict: false,
    nationality_is_strict: false,
    ...fixture.details.find((j) => j.id === card.id),
  });
});
export const previewEvents = fixture.events;
export const previewRoles = fixture.roles;
export function previewJobs(
  jobs: Job[],
  params: JobFilters & { sort?: string; include_featured?: boolean },
  worker: boolean,
) {
  const owned = worker ? fixture.roles.map((r) => r.browse_role_id) : [];
  const anchors = jobs.filter((j) =>
    [...owned, params.browse_role_id].includes(j.role.id),
  );
  function rank(j: Job) {
    if (j.role.id === params.browse_role_id) return 0;
    if (owned.includes(j.role.id)) return 1;
    if (anchors.some((a) => a.subcategory.id === j.subcategory.id)) return 2;
    if (
      anchors.some((a) =>
        a.skills.some((s) => j.skills.some((other) => other.id === s.id)),
      )
    )
      return 3;
    return 4;
  }
  const term = params.search?.trim().toLowerCase();
  // Use the clock of the supplied examples so the dated preview remains repeatable.
  const now = Date.parse("2027-01-13T12:00:00+03:00");
  const base = jobs.filter((j) => {
    if (params.view === "recommended" && rank(j) === 4) return false;
    if (params.view === "closing_soon") {
      const deadline = Date.parse(j.application_deadline_at || "");
      if (!(
        j.applications_are_open &&
        deadline >= now &&
        deadline <= now + 72 * 3600000
      ))
        return false;
    }
    return (
      !term ||
      [
        j.title_en,
        j.title_ar,
        j.job_code,
        ...[j.event, j.role, ...j.skills].flatMap((v) => [
          v?.name_en,
          v?.name_ar,
        ]),
      ].some((v) => v?.toLowerCase().includes(term))
    );
  });
  const matches = (j: Job, except?: Dimension) =>
    keys.every(
      (k) =>
        k === except ||
        !params[k]?.length ||
        params[k]!.includes(j[fields[k]]?.id ?? ""),
    );
  const items = base.filter((j) => matches(j));
  if (params.view === "closing_soon")
    items.sort(
      (a, b) =>
        Date.parse(a.application_deadline_at!) -
        Date.parse(b.application_deadline_at!),
    );
  else if (params.sort !== "latest") items.sort((a, b) => rank(a) - rank(b));
  const menus: Record<string, Named[] | boolean[]> = {
    applications_open: [...new Set(items.map((j) => j.applications_are_open))],
  };
  for (const key of keys) {
    const choices = new Map<string, Named>();
    for (const j of base) {
      const value = j[fields[key]];
      if (value && matches(j, key)) choices.set(value.id, value);
    }
    menus[dimensions[key]] = [...choices.values()].sort((a, b) =>
      a.name_en.localeCompare(b.name_en),
    );
  }
  return {
    items,
    menus,
    featured: items
      .filter((j) => j.is_featured && j.applications_are_open)
      .slice(0, 5),
  };
}

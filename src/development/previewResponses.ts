import { demoRosterJobs, previewOperations } from "./previewOperations";
import { previewHiring } from "./previewHiring";
import type { AxiosRequestConfig } from "axios";
import { ApiError } from "../api/client";
import {
  previewStore,
  publishedPreviewRecords,
} from "../features/admin/events/preview";
import { sampleOpportunity as job } from "./fixtures/opportunity";
import { sampleAccounts } from "./fixtures/staffAccounts";

import {
  discoverySamples,
  previewEvents,
  previewRoles,
  previewJobs,
} from "./previewDiscovery";

const event = {
  ...job.event,
  description_en: job.overview_en,
  description_ar: job.overview_ar,
  industry: job.event_type,
  event_type: job.event_type,
  country: job.country,
  region: job.region,
  city: job.city,
  timezone: job.timezone,
  venue_name_en: job.venue_name_en,
  venue_name_ar: job.venue_name_ar,
  starts_on: "2027-01-20",
  ends_on: "2027-01-21",
};
const title = { title_en: job.title_en, title_ar: job.title_ar };
const person = { full_name_en: "Noura Ali", full_name_ar: "نورة علي" };
const staffing = { required_slots: 8, assigned_slots: 4, pending_slots: 1 };

export async function previewResponse({
  url = "",
  method = "get",
  params = {},
  data = {},
}: AxiosRequestConfig) {
  if (url === "/workers/me/forms/file-options")
    return {
      documents: [],
      upload: {
        allowed_mime_types: ["application/pdf", "image/jpeg", "image/png"],
        max_size_bytes: 921600,
      },
    };
  if (url.startsWith("/admin/form-responses/") && url.includes("/files/")) {
    const response = await caches.open("matloob-preview-form-files");
    const file = await response.match(url);
    if (file) return file.blob();
    throw new ApiError("file_unavailable", 404);
  }
  const operations = previewOperations({url,method,params,data});
  if (operations !== undefined) return operations;
  const hiring = previewHiring({ url, method, params, data });
  if (hiring !== undefined) {
    if (
      data instanceof FormData &&
      data.get("file") instanceof File &&
      hiring &&
      "files" in hiring
    ) {
      const file = data.get("file") as File,
        response =
          hiring as import("../features/reviews/workerRole").RoleResponse;
      const ids = response.answers[url.split("/")[8]];
      if (Array.isArray(ids) && ids.length) {
        const cache = await caches.open("matloob-preview-form-files");
        await cache.put(
          "/admin/form-responses/" +
            response.response_id +
            "/files/" +
            ids[ids.length - 1],
          new Response(file, { headers: { "Content-Type": file.type } }),
        );
      }
    }
    return hiring;
  }
  const page = Number(params.page || 1),
    size = Number(params.page_size || 20);
  function paged<T>(rows: T[]) {
    return {
      items: rows.slice((page - 1) * size, page * size),
      pagination: {
        page,
        total_items: rows.length,
        total_pages: Math.ceil(rows.length / size),
        has_next: page * size < rows.length,
      },
    };
  }
  const matches = (...values: (string | null | undefined)[]) =>
    !params.search ||
    values.some((v) =>
      v?.toLowerCase().includes(String(params.search).toLowerCase()),
    );
  if (
    url.startsWith("/auth/admins") ||
    url.startsWith("/admin/worker-accounts")
  )
    return sampleAccounts(url, method.toUpperCase(), params, data);
  if (method.toLowerCase() !== "get")
    throw new ApiError("unsupported_preview_action", 400);
  if (url === "/admin/dashboard")
    return {
      registrations: 1,
      pending_profile_reviews: 1,
      pending_role_reviews: 1,
      published_jobs: 1,
      applications: 1,
      payment_records: 1,
      draft_policies: 1,
      staffing,
    };
  if (url === "/admin/reports/operations")
    return { jobs: [{ ...title, ...staffing, job_opportunity_id: job.id }] };
  if (url.endsWith("/staffing"))
    return {
      timezone: job.timezone,
      occurrences: job.shifts.flatMap((s) =>
        s.occurrences.map((o) => ({
          ...o,
          job_shift_occurrence_id: o.id,
          shift_name_en: s.name_en,
          shift_name_ar: s.name_ar,
          assigned_count: 1,
          pending_count: 0,
        })),
      ),
    };
  if (url === "/admin/jobs") return paged([...discoverySamples, job]);
  if (url.endsWith("/applications"))
    return paged([
      {
        ...person,
        id: "sample-application",
        role_name_en: job.role.name_en,
        role_name_ar: job.role.name_ar,
        submitted_at: "2027-01-15",
      },
    ]);
  if (url === "/admin/finance/payments")
    return paged([
      {
        ...title,
        ...person,
        id: "sample-payment",
        payment_date: "2027-01-25",
        amount: "450",
        currency_code: "SAR",
        status: "recorded",
      },
    ]);
  if (url === "/admin/policies")
    return paged([
      {
        version_id: "terms",
        title_en: "Terms of use",
        title_ar: "شروط الاستخدام",
        version_label: "1.0",
      },
    ]);
  const { events: publishedEvents, jobs: publishedJobs } =
    publishedPreviewRecords();
  if (url === "/events")
    return paged(
      [...previewEvents, event, ...publishedEvents].filter((e) =>
        matches(e.name_en, e.name_ar),
      ),
    );
  if (url.startsWith("/events/"))
    return [...previewEvents, event, ...publishedEvents].find(
      (e) => url === "/events/" + e.id,
    );

  const jobs = [
    { ...job, industry: event.industry },
    ...(await Promise.all(
      publishedJobs.map((j) => previewStore.workerPreview(j.id)),
    )),
  ];
  const countryId = "00000000-0000-4000-a000-000000000100";
  function places(kind: "region" | "city") {
    const unique = new Map(
      jobs.flatMap((j) => (j[kind] ? [[j[kind]!.id, j[kind]!] as const] : [])),
    );
    return [...unique.values()].map((v, i) => ({
      ...v,
      sourceId: v.id,
      id:
        "00000000-0000-4000-a000-" +
        String((kind === "region" ? 200 : 300) + i).padStart(12, "0"),
      country_id: countryId,
      code: v.id,
      is_active: true,
      sort_order: i,
    }));
  }
  const regions = places("region"),
    cities = places("city").map((c) => ({
      ...c,
      region_id:
        regions.find((r) =>
          jobs.some(
            (j) => j.city?.id === c.sourceId && j.region?.id === r.sourceId,
          ),
        )?.id ?? null,
    }));
  if (url === "/reference-data/countries")
    return {
      countries: [
        {
          ...job.country,
          id: countryId,
          iso2: "SA",
          iso3: "SAU",
          dial_code: "+966",
          nationality_name_en: "Saudi",
          nationality_name_ar: "سعودي",
          is_active: true,
          sort_order: 0,
        },
      ],
    };
  if (url === "/reference-data/regions")
    return { regions: regions.filter((r) => matches(r.name_en, r.name_ar)) };
  if (url === "/reference-data/cities")
    return {
      cities: cities.filter(
        (c) =>
          (!params.region_id || c.region_id === params.region_id) &&
          matches(c.name_en, c.name_ar),
      ),
    };
  if (url === "/workers/me/browse-roles") return previewRoles;
  // Keep the full editorial sample accessible through its event and direct detail page.
  const catalogue = [
    ...discoverySamples,
    ...jobs.filter(
      (j) => j.id !== job.id || params.event_id?.includes(event.id),
    ),
  ];
  if (url === "/jobs" || url === "/jobs/filters") {
    const listing = previewJobs(
      catalogue,
      params,
      window.location.pathname.endsWith("/jobs-signed-in"),
    );
    if (url === "/jobs/filters") return listing.menus;
    return {
      ...paged(listing.items),
      ...(params.include_featured && { featured: listing.featured }),
    };
  }
  if (url.startsWith("/jobs/filters/")) {
    const key = url.endsWith("/roles")
      ? "role"
      : url.endsWith("/categories")
        ? "category"
        : "industry";
    const choices = catalogue.flatMap((j) =>
      j[key] && matches(j[key]?.name_en, j[key]?.name_ar) ? [j[key]!] : [],
    );
    return paged([...new Map(choices.map((v) => [v.id, v])).values()]);
  }
  if (url.startsWith("/jobs/")) {
    const rosterJob = demoRosterJobs.find(item => url.split("/")[2] === item.job_id);
    const soundCrew = discoverySamples.find(item => item.id === "11c9e952-10cb-4145-aa1a-81656d023ac4");
    const rosterRecords = rosterJob && soundCrew ? [{
      ...soundCrew,
      id: rosterJob.job_id,
      title_en: rosterJob.title_en,
      title_ar: rosterJob.title_ar,
      shifts: [{
        id: rosterJob.job_id,
        name_en: rosterJob.occurrences[0].shift_name_en,
        name_ar: rosterJob.occurrences[0].shift_name_ar,
        occurrences: rosterJob.occurrences.map(o => ({
          id: o.job_shift_occurrence_id, starts_at: o.starts_at, ends_at: o.ends_at,
          headcount_required: o.headcount_required, break_minutes: 0, status: o.status,
        })),
      }],
    }] : [];
    const record = [...rosterRecords, ...discoverySamples, ...jobs].find(
      (j) => j.id === url.split("/")[2],
    );
    if (record && url.endsWith("/application-eligibility")) {
      const eligible = previewRoles.some(
        (r) => r.browse_role_id === record.role.id,
      );
      return {
        can_apply: eligible,
        code: eligible ? "eligible" : "job_role_required",
        message: eligible ? "" : "Add this occupation to your profile.",
        taxonomy_role_id: record.role.id,
        application_id: null,
      };
    }
    if (record) return record;
  }
  throw new ApiError("preview_record_unavailable", 404);
}

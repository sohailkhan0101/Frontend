import { guestPreview } from "../../app/guestPreview";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Link,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, X } from "lucide-react";
import {
  discoveryApi,
  dimensions,
  type Dimension,
  type JobFilters,
  type Named,
} from "../../api/discovery.api";
import { session, useSession } from "../../stores/session";
import { LanguageSelectionDialog } from "../auth/LanguageSelectionDialog";
import { JobsHero, JobsFooter, useListingsLayout } from "./JobsLayout";
import { BrowsingRoleSelect } from "./BrowsingRoleSelect";
import { LookupFilter } from "./DiscoveryFilters";
import {
  useDiscoveryText,
  ListingCard,
  ReadState,
  Pages,
  discoveryQuery,
} from "./discoveryUi";
import "./discovery.css";

function pageNumber(params: URLSearchParams) {
  const n = Number(params.get("page"));
  return Number.isSafeInteger(n) && n > 0 ? n : 1;
}
function JobsResults({
  filters,
  page,
  change,
  toolbar,
  featured = false,
  latest = false,
  previewWorker = false,
}: {
  filters: JobFilters;
  page: number;
  change: (p: number) => void;
  featured?: boolean;
  latest?: boolean;
  previewWorker?: boolean;
  toolbar?: (total?: number) => ReactNode;
}) {
  const auth = useSession();
  const { say } = useDiscoveryText();
  const q = useQuery({
    ...discoveryQuery,
    queryKey: [
      "published-jobs",
      filters,
      featured,
      latest,
      previewWorker,
      page,
      auth.kind,
      session.generation(),
    ],
    queryFn: ({ signal }) =>
      discoveryApi.jobs(filters, page, signal, {
        ...(latest && { sort: "latest" }),
        ...(featured && { include_featured: true }),
        ...(guestPreview && { page_size: 2 }),
      }),
  });
  const last = q.data && Math.max(1, q.data.pagination.total_pages);
  useEffect(() => {
    if (last && page > last) change(last);
  }, [last, page, change]);
  return (
    <>
      {toolbar?.(q.data?.pagination.total_items)}
      <div id="jobs-results-panel">
        {!q.data || q.isError ? (
          <ReadState error={q.error} retry={q.refetch} />
        ) : (
          <>
            {featured && !!q.data.featured?.length && (
              <section className="discovery-featured">
                <h2>{say("Featured jobs", "وظائف مميزة")}</h2>
                <div className="jobs-grid">
                  {q.data.featured.map((j) => (
                    <ListingCard key={j.id} job={j} />
                  ))}
                </div>
              </section>
            )}
            {featured && !!q.data.featured?.length && !!q.data.items.length && (
              <h2>{say("Matching jobs", "الوظائف المطابقة")}</h2>
            )}
            {q.data.items.length ? (
              <div className="jobs-grid">
                {q.data.items.map((j) => (
                  <ListingCard key={j.id} job={j} />
                ))}
              </div>
            ) : (
              <p>
                {filters.view === "recommended" && !filters.browse_role_id
                  ? say(
                      "No recommendations. Choose an occupation in Browsing for to explore matches.",
                      "لا توجد توصيات. اختر دوراً مهنياً لعرض الوظائف المناسبة.",
                    )
                  : say("No matching jobs.", "لا توجد وظائف مطابقة.")}
              </p>
            )}
            <Pages
              page={page}
              total={q.data.pagination.total_pages}
              change={change}
            />
          </>
        )}
      </div>
    </>
  );
}

export function PublicJobs({
  previewWorker = false,
}: { previewWorker?: boolean } = {}) {
  const location = useLocation();
  const { say, name, t } = useDiscoveryText();
  const auth = useSession();
  const [params, setParams] = useSearchParams();
  const labelKey = (guestPreview ? "preview." : "") + "discovery.filter-labels";
  const [labels, setLabels] = useState<Record<string, Named>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(labelKey) || "{}") || {};
    } catch {
      return {};
    }
  });
  function remember(item: Named) {
    const next = { ...labels, [item.id]: item };
    setLabels(next);
    try {
      sessionStorage.setItem(labelKey, JSON.stringify(next));
    } catch {
      /* Memory fallback. */
    }
  }
  const page = pageNumber(params),
    search = params.get("search") || "";
  const listings = useListingsLayout(),
    searchInput = useRef<HTMLInputElement>(null);
  const groups = [
    ["category_id", "categories", say("Categories", "الفئات")],
    ["industry_id", "industries", say("Industries", "القطاعات")],
    ["region_id", "regions", say("Regions", "المناطق")],
    ["city_id", "cities", say("Cities", "المدن")],
    ["event_id", "events", say("Events", "الفعاليات")],
    [
      "experience_level_id",
      "experience_levels",
      say("Experience level", "مستوى الخبرة"),
    ],
    ["role_id", "roles", say("Exact role", "الدور المحدد")],
  ] as const;
  const selectedTab = params.get("tab");
  const tab =
    selectedTab === "recommended" ||
    selectedTab === "closing_soon" ||
    selectedTab === "featured"
      ? selectedTab
      : "all";
  const latest = tab !== "closing_soon" && params.get("sort") === "latest";
  const filters: JobFilters = { view: tab === "featured" ? "all" : tab };
  for (const [key] of groups) {
    const values = [...new Set(params.getAll(key).filter(Boolean))];
    if (values.length) filters[key] = values;
  }
  const browsingRole = params.get("browse_role_id") || "";
  if (browsingRole) filters.browse_role_id = browsingRole;
  if (search.trim()) filters.search = search.trim();
  const menus = useQuery<Awaited<ReturnType<typeof discoveryApi.menus>>>({
    ...discoveryQuery,
    queryKey: [
      "discovery-menus",
      filters,
      auth.kind,
      session.generation(),
      previewWorker,
    ],
    placeholderData: (previous, query) =>
      query?.queryKey[2] === auth.kind &&
      query.queryKey[3] === session.generation() &&
      query.queryKey[4] === previewWorker
        ? previous
        : undefined,
    queryFn: ({ signal }) => discoveryApi.menus(filters, signal),
  });
  useEffect(() => {
    if (
      params.has("applications_open") ||
      ["open", "closed"].includes(params.get("tab") || "")
    ) {
      const next = new URLSearchParams(params);
      next.delete("applications_open");
      if (["open", "closed"].includes(next.get("tab") || ""))
        next.delete("tab");
      setParams(next, { replace: true });
    }
  }, [params, setParams]);
  function update(key: string, value: string | string[]) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (key !== "page") next.delete("page");
        next.delete(key);
        for (const v of Array.isArray(value) ? value : [value])
          if (v) next.append(key, v);
        return next;
      },
      { replace: key === "search", preventScrollReset: true },
    );
  }
  function toggle(key: Dimension, id: string) {
    const values = filters[key] ?? [];
    update(
      key,
      values.includes(id) ? values.filter((v) => v !== id) : [...values, id],
    );
  }
  function clear() {
    const next = new URLSearchParams(params);
    for (const key of [...Object.keys(dimensions), "search", "page"])
      next.delete(key);
    setParams(next);
  }
  const languageOpen = ["langSelect", "selectLanguage"].some((key) =>
    ["1", "true"].includes(params.get(key) || ""),
  );
  function closeLanguage() {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("selectLanguage");
        next.delete("langSelect");
        return next;
      },
      { replace: true },
    );
  }
  const signedIn = previewWorker || auth.kind === "access";
  return (
    <div className="jobs-page">
      <JobsHero searchInput={searchInput} />
      <div className="jobs-content-wrap jobs-listings" ref={listings}>
        <div className="jobs-top-search-sticky-container">
          <div className="jobs-top-search-bar jobs-browse-toolbar">
            <BrowsingRoleSelect
              key={String(signedIn) + session.generation()}
              signedIn={signedIn}
              value={browsingRole}
              onChange={(value) => update("browse_role_id", value)}
            />
            <div className="jobs-top-search-input-wrap">
              <Search size={18} className="jobs-search-icon" />
              <input
                ref={searchInput}
                className="jobs-top-search-input"
                type="search"
                aria-label={t("searchPlaceholder")}
                placeholder={t("searchPlaceholder")}
                maxLength={255}
                value={search}
                onChange={(e) => update("search", e.target.value)}
              />
            </div>
          </div>
        </div>
        <div className="jobs-layout-container">
          <aside className="jobs-sidebar">
            <div className="jobs-sidebar-header">
              <div className="jobs-sidebar-title-wrap">
                <SlidersHorizontal size={17} />
                <h2 className="jobs-sidebar-title">{t("filtersHeading")}</h2>
              </div>
              {(search || groups.some(([key]) => filters[key]?.length)) && (
                <button className="jobs-sidebar-clear-btn" onClick={clear}>
                  {t("clearFilters")}
                </button>
              )}
            </div>
            <div className="jobs-selected-filters">
              {groups.flatMap(([key, kind, title]) =>
                (filters[key] ?? []).map((id, index) => {
                  const label =
                    menus.data?.[kind].find((r) => r.id === id) ?? labels[id];
                  return (
                    <button key={key + id} onClick={() => toggle(key, id)}>
                      {title} ·{" "}
                      {label ? name(label) : (index + 1).toLocaleString()}
                      <X size={14} />
                    </button>
                  );
                }),
              )}
            </div>
            {(menus.isError || !menus.data) && (
              <ReadState error={menus.error} retry={menus.refetch} />
            )}
            {groups.map(([key, kind, title]) => (
              <LookupFilter
                key={key}
                title={title}
                items={menus.data?.[kind] ?? []}
                selected={filters[key] ?? []}
                choose={(item) => {
                  remember(item);
                  toggle(key, item.id);
                }}
              />
            ))}
          </aside>
          <div className="jobs-main-content">
            <JobsResults
              featured={tab === "featured"}
              latest={latest}
              previewWorker={previewWorker}
              filters={filters}
              page={page}
              change={(v) => update("page", String(v))}
              toolbar={(total) => (
                <div className="jobs-view-tabs">
                  {[
                    ["all", say("All jobs", "كل الوظائف")],
                    ["recommended", say("Recommended", "موصى بها")],
                    ["closing_soon", say("Closing soon", "تغلق قريباً")],
                    ["featured", say("Featured", "مميزة")],
                  ].map(([value, title]) => (
                    <button
                      key={value}
                      aria-pressed={tab === value}
                      onClick={() => update("tab", value)}
                    >
                      {title}
                      {tab === value && total !== undefined && (
                        <span className="jobs-count-badge"> ({total})</span>
                      )}
                    </button>
                  ))}
                  {tab === "closing_soon" && (
                    <span>
                      {say("Earliest deadline", "الأقرب موعداً للإغلاق")}
                    </span>
                  )}
                  <Link
                    className="discovery-events-link"
                    state={{ origin: location.pathname + location.search }}
                    to="/events"
                  >
                    {say("Explore events", "استكشف الفعاليات")}
                  </Link>
                </div>
              )}
            />
          </div>
        </div>
      </div>
      <LanguageSelectionDialog
        isOpen={languageOpen}
        onContinue={closeLanguage}
        onClose={closeLanguage}
      />
      <JobsFooter
        signedIn={signedIn}
        onboardingPath={signedIn ? "/profile" : "/register"}
        onboardingLabel={t(signedIn ? "myProfile" : "signUpAction")}
      />
    </div>
  );
}

export { PublicEvents } from "./PublicEvents";

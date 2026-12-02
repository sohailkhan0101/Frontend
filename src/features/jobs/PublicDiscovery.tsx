import { useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, X } from "lucide-react";
import {
  discoveryApi,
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
}: {
  filters: JobFilters;
  page: number;
  change: (p: number) => void;
  toolbar?: (total?: number) => ReactNode;
}) {
  const auth = useSession();
  const { say } = useDiscoveryText();
  const q = useQuery({
    ...discoveryQuery,
    queryKey: [
      "published-jobs",
      filters,
      page,
      auth.kind,
      session.generation(),
    ],
    queryFn: ({ signal }) => discoveryApi.jobs(filters, page, signal),
  });
  return (
    <>
      {toolbar?.(q.data?.pagination.total_items)}
      <div id="jobs-results-panel">
        {!q.data || q.isError ? (
          <ReadState error={q.error} retry={q.refetch} />
        ) : (
          <>
            {q.data.items.length ? (
              <div className="jobs-grid">
                {q.data.items.map((j) => (
                  <ListingCard key={j.id} job={j} />
                ))}
              </div>
            ) : (
              <p>{say("No matching jobs.", "لا توجد وظائف مطابقة.")}</p>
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

export function PublicJobs() {
  const { say, name, t } = useDiscoveryText();
  const auth = useSession();
  const [params, setParams] = useSearchParams();
  const [labels, setLabels] = useState<Record<string, Named>>({});
  const page = pageNumber(params),
    search = params.get("search") || "";
  const listings = useListingsLayout(),
    searchInput = useRef<HTMLInputElement>(null);
  const groups = [
    ["category_id", "categories", say("Categories", "الفئات")],
    ["industry_id", "industries", say("Industries", "القطاعات")],
    ["region_id", "regions", say("Regions", "المناطق")],
    ["city_id", "cities", say("Cities", "المدن")],
    ["role_id", "roles", say("Exact role", "الدور المحدد")],
  ] as const;
  const filters: JobFilters = {};
  for (const [key] of groups) {
    const v = params.get(key);
    if (v) filters[key] = v;
  }
  const browsingRole = params.get("browse_role_id") || "";
  if (browsingRole) filters.browse_role_id = browsingRole;
  if (search.trim()) filters.search = search.trim();
  const availability = params.get("applications_open");
  if (availability === "true" || availability === "false")
    filters.applications_open = availability;
  function update(key: string, value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (key !== "page") next.delete("page");
        if (key === "region_id") next.delete("city_id");
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: key === "search", preventScrollReset: true },
    );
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
  const signedIn = auth.kind === "access";
  return (
    <div className="jobs-page">
      <JobsHero searchInput={searchInput} />
      <div className="jobs-content-wrap jobs-listings" ref={listings}>
        <div className="jobs-top-search-sticky-container">
          <div className="jobs-top-search-bar jobs-browse-toolbar">
            <BrowsingRoleSelect
              key={auth.kind + session.generation()}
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
              {Object.keys(filters).some((key) => key !== "browse_role_id") && (
                <button
                  className="jobs-sidebar-clear-btn"
                  onClick={() =>
                    setParams(
                      browsingRole ? { browse_role_id: browsingRole } : {},
                    )
                  }
                >
                  {t("clearFilters")}
                </button>
              )}
            </div>
            <div className="jobs-selected-filters">
              {groups
                .filter(([key]) => filters[key])
                .map(([key, , title]) => (
                  <button key={key} onClick={() => update(key, "")}>
                    {title}
                    {labels[filters[key]!] &&
                      " · " + name(labels[filters[key]!])}
                    <X size={14} />
                  </button>
                ))}
            </div>
            {groups.map(([key, kind, title]) => (
              <LookupFilter
                key={key}
                kind={kind}
                title={title}
                value={filters[key] || ""}
                region={kind === "cities" ? filters.region_id : undefined}
                choose={(v) => {
                  if (v) setLabels((prev) => ({ ...prev, [v.id]: v }));
                  update(key, v?.id || "");
                }}
              />
            ))}
          </aside>
          <div className="jobs-main-content">
            <JobsResults
              filters={filters}
              page={page}
              change={(v) => update("page", String(v))}
              toolbar={(total) => (
                <div className="jobs-view-tabs">
                  {[
                    ["", say("All jobs", "كل الوظائف")],
                    ["true", say("Open", "متاحة")],
                    ["false", say("Closed", "مغلقة")],
                  ].map(([value, title]) => (
                    <button
                      key={value}
                      aria-pressed={(filters.applications_open || "") === value}
                      onClick={() => update("applications_open", value)}
                    >
                      {title}
                      {(filters.applications_open || "") === value &&
                        total !== undefined && (
                          <span className="jobs-count-badge"> ({total})</span>
                        )}
                    </button>
                  ))}
                  <Link className="discovery-events-link" to="/events">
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

export function PublicEvents() {
  const { id } = useParams();
  const { say, name, local, locale } = useDiscoveryText();
  const [params, setParams] = useSearchParams();
  const page = pageNumber(params),
    search = params.get("search") || "";
  const events = useQuery({
    ...discoveryQuery,
    enabled: !id,
    queryKey: ["published-events", search, page],
    queryFn: ({ signal }) => discoveryApi.events(search.trim(), page, signal),
  });
  const detail = useQuery({
    ...discoveryQuery,
    enabled: !!id,
    queryKey: ["published-event", id],
    queryFn: ({ signal }) => discoveryApi.event(id!, signal),
  });
  function change(p: number) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("page", String(p));
      return next;
    });
  }
  const event = detail.data;
  const date = (v: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(v));
  return (
    <div className="job-detail-page discovery-events">
      <Link className="job-back-link" to={id ? "/events" : "/jobs"}>
        {id ? say("All events", "كل الفعاليات") : say("All jobs", "كل الوظائف")}
      </Link>
      {id ? (
        event ? (
          <>
            <header className="job-section-card">
              <h1>{name(event)}</h1>
              <p>{local(event.description_en, event.description_ar)}</p>
              <p>
                {[name(event.event_type), name(event.industry)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p>
                {[
                  local(event.venue_name_en, event.venue_name_ar),
                  name(event.city),
                  name(event.region),
                  name(event.country),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p>
                {[event.starts_on, event.ends_on]
                  .filter((v): v is string => !!v)
                  .map(date)
                  .join(" – ")}
              </p>
            </header>
            <h2>{say("Jobs at this event", "وظائف هذه الفعالية")}</h2>
            <JobsResults
              filters={{ event_id: id }}
              page={page}
              change={change}
            />
          </>
        ) : (
          <ReadState error={detail.error} retry={detail.refetch} />
        )
      ) : (
        <>
          <h1>{say("Events", "الفعاليات")}</h1>
          <input
            className="jobs-filter-search"
            type="search"
            aria-label={say("Search events", "البحث عن الفعاليات")}
            placeholder={say("Search events", "البحث عن الفعاليات")}
            value={search}
            maxLength={255}
            onChange={(e) =>
              setParams(e.target.value ? { search: e.target.value } : {}, {
                replace: true,
              })
            }
          />
          {!events.data || events.isError ? (
            <ReadState error={events.error} retry={events.refetch} />
          ) : (
            <>
              <div className="jobs-grid">
                {events.data.items.map((e) => (
                  <article className="job-section-card" key={e.id}>
                    <h2>
                      <Link to={"/events/" + e.id}>{name(e)}</Link>
                    </h2>
                    <p>
                      {[local(e.venue_name_en, e.venue_name_ar), name(e.city)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {e.starts_on && <p>{date(e.starts_on)}</p>}
                  </article>
                ))}
              </div>
              {!events.data.items.length && (
                <p>{say("No matching events.", "لا توجد فعاليات مطابقة.")}</p>
              )}
              <Pages
                page={page}
                total={events.data.pagination.total_pages}
                change={change}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

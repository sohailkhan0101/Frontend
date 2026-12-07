import { useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  Clock,
  ExternalLink,
  Flag,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { discoveryApi, type PublicJob } from "../../api/discovery.api";
import { session, useSession } from "../../stores/session";
import { AdminPagination } from "../admin/AdminPagination";
import {
  ListingCard,
  ReadState,
  useDiscoveryText,
  discoveryQuery,
} from "./discoveryUi";
import "./publicEvents.css";

type EventRow = Awaited<ReturnType<typeof discoveryApi.event>>;
type Option = { value: string; label: string };
type Facet = { key: string; label: string; options: Option[] };
type Text = ReturnType<typeof useDiscoveryText>;

// The public API pages events by search. Load all matching pages before applying
// the directory's local facets, sorting and six-card pagination.
async function allPages<T>(
  load: (
    page: number,
  ) => Promise<{ items: T[]; pagination: { has_next: boolean } }>,
) {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const result = await load(page);
    items.push(...result.items);
    if (!result.pagination.has_next) return items;
  }
}
function imageFor(e?: EventRow) {
  const subject = [
    e?.event_type?.name_en,
    e?.name_en,
    e?.industry?.name_en,
  ].join(" ");
  const n = /heritage|craft/i.test(subject)
    ? 1
    : /music|concert|live/i.test(subject)
      ? 2
      : /art|cultural|exhibit/i.test(subject)
        ? 3
        : /summit|expo|business|conference/i.test(subject)
          ? 4
          : 1;
  return "/brand/events/scene-" + n + ".webp";
}
function dates(e: EventRow, locale: string) {
  const fmt = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return [...new Set([e.starts_on, e.ends_on])]
    .filter((d): d is string => !!d)
    .map((d) => fmt.format(new Date(d)))
    .join(" – ");
}
function options(rows: Option[]) {
  return [
    ...new Map(rows.filter((x) => x.value).map((x) => [x.value, x])).values(),
  ];
}
function Picker({
  facet,
  value,
  change,
}: {
  facet: Facet;
  value: string;
  change: (v: string) => void;
}) {
  return (
    <select
      aria-label={facet.label}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">{facet.label}</option>
      {facet.options.map((o) => (
        <option value={o.value} key={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
function Facets({
  facets,
  values,
  change,
  clear,
}: {
  facets: Facet[];
  values: URLSearchParams;
  change: (k: string, v: string) => void;
  clear: () => void;
}) {
  const { say } = useDiscoveryText();
  return (
    <aside className="ev-facets">
      <header>
        <strong>
          <SlidersHorizontal size={18} />
          {say("Filters", "التصفية")}
        </strong>
        <button onClick={clear}>{say("Clear filters", "مسح الفلاتر")}</button>
      </header>
      {facets.map((f) => (
        <details key={f.key}>
          <summary>{f.label}</summary>
          <Picker
            facet={f}
            value={values.get(f.key) || ""}
            change={(v) => change(f.key, v)}
          />
        </details>
      ))}
    </aside>
  );
}
function photoHero(text: Text, e?: EventRow) {
  const { say, local, name, locale } = text;
  return (
    <header
      className="ev-hero"
      style={{ backgroundImage: "url(" + imageFor(e) + ")" }}
    >
      <div className="ev-hero-copy">
        <small>
          {e
            ? say("Event", "فعالية")
            : say("Explore events", "استكشف الفعاليات")}
        </small>
        <h1>
          {e
            ? name(e)
            : say("Discover Upcoming Events", "اكتشف الفعاليات القادمة")}
        </h1>
        <p>
          {e
            ? local(e.description_en, e.description_ar)
            : say(
                "Explore events and find opportunities to work with festivals and experiences across Saudi Arabia.",
                "استكشف الفعاليات وفرص العمل في المهرجانات والتجارب في أنحاء المملكة.",
              )}
        </p>
        {e && (
          <div className="ev-meta">
            {[
              [local(e.venue_name_en, e.venue_name_ar), name(e.city)]
                .filter(Boolean)
                .join(", "),
              dates(e, locale),
              name(e.industry),
            ].map(
              (v, i) =>
                v && (
                  <span key={i}>
                    {i === 0 ? (
                      <MapPin size={16} />
                    ) : i === 1 ? (
                      <CalendarDays size={16} />
                    ) : (
                      <BriefcaseBusiness size={16} />
                    )}{" "}
                    {v}
                  </span>
                ),
            )}
          </div>
        )}
      </div>
    </header>
  );
}
function useControls() {
  const [params, set] = useSearchParams();
  const loc = useLocation();
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (key !== "page") next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    set(next, { replace: key === "search", state: loc.state });
  }
  function reset() {
    const next = new URLSearchParams();
    if (params.has("tab")) next.set("tab", params.get("tab")!);
    set(next, { state: loc.state });
  }
  return { params, update, reset, loc, set };
}
function Counter({ id }: { id: string }) {
  const { say, locale } = useDiscoveryText();
  const auth = useSession();
  const q = useQuery({
    ...discoveryQuery,
    queryKey: ["event-job-count", id, auth.kind, session.generation()],
    queryFn: ({ signal }) =>
      discoveryApi.jobs({ event_id: [id] }, 1, signal, { page_size: 1 }),
    staleTime: 60000,
  });
  return q.data ? (
    <span className="ev-count">
      <BriefcaseBusiness size={14} />
      {q.data.pagination.total_items.toLocaleString(locale)}{" "}
      {say("Jobs", "وظائف")}
    </span>
  ) : null;
}
function Directory() {
  const text = useDiscoveryText(),
    { say, local, name, locale } = text;
  const { params, update, loc, set, reset } = useControls();
  const [draft, setDraft] = useState(() => new URLSearchParams(params));
  const [last, setLast] = useState(params.toString());
  if (last !== params.toString()) {
    setLast(params.toString());
    setDraft(new URLSearchParams(params));
  }
  const draftChange = (k: string, v: string) =>
    setDraft((prev) => {
      const n = new URLSearchParams(prev);
      if (v) n.set(k, v);
      else n.delete(k);
      return n;
    });
  const search = params.get("search") || "";
  const q = useQuery({
    ...discoveryQuery,
    queryKey: ["events-directory", search],
    queryFn: ({ signal }) =>
      allPages((p) => discoveryApi.events(search, p, signal)),
  });
  const rows = q.data || [];
  const fields = [
    ["event_type", say("Event type", "نوع الفعالية")],
    ["industry", say("Industry", "القطاع")],
    ["region", say("Region", "المنطقة")],
    ["city", say("City", "المدينة")],
  ] as const;
  const facets: Facet[] = fields.map(([key, label]) => ({
    key,
    label,
    options: options(
      rows.flatMap((e) =>
        e[key] ? [{ value: e[key]!.id, label: name(e[key]) }] : [],
      ),
    ),
  }));
  const month = (v: string) =>
    new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(v + "-01"));
  facets.push({
    key: "month",
    label: say("Date range", "الفترة الزمنية"),
    options: options(
      rows.flatMap((e) =>
        e.starts_on
          ? [
              {
                value: e.starts_on.slice(0, 7),
                label: month(e.starts_on.slice(0, 7)),
              },
            ]
          : [],
      ),
    ).sort((a, b) => a.value.localeCompare(b.value)),
  });
  const filtered = rows
    .filter(
      (e) =>
        fields.every(([k]) => !params.get(k) || params.get(k) === e[k]?.id) &&
        (!params.get("month") || e.starts_on?.startsWith(params.get("month")!)),
    )
    .sort((a, b) =>
      params.get("sort") === "name"
        ? name(a).localeCompare(name(b), locale)
        : (a.starts_on || "9999").localeCompare(b.starts_on || "9999"),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 6)),
    page = Math.min(pages, Math.max(1, Number(params.get("page")) || 1));
  return (
    <div className="ev-page">
      {loc.state?.origin && (
        <nav className="ev-crumb">
          <Link to={loc.state.origin} state={loc.state.parent}>
            {say("Back to jobs", "العودة إلى الوظائف")}
          </Link>
        </nav>
      )}
      {photoHero(text)}
      <form
        className="ev-bar"
        onSubmit={(e) => {
          e.preventDefault();
          const next = new URLSearchParams(draft);
          next.delete("page");
          set(next, { state: loc.state });
        }}
      >
        <label className="ev-search">
          <Search />
          <input
            aria-label={say("Search events", "بحث الفعاليات")}
            value={draft.get("search") || ""}
            onChange={(e) => draftChange("search", e.target.value)}
            placeholder={say(
              "Search by event name or keyword…",
              "ابحث باسم الفعالية أو كلمة مفتاحية…",
            )}
          />
        </label>
        {[facets[0], facets[3], facets[4]].map((f) => (
          <Picker
            key={f.key}
            facet={f}
            value={draft.get(f.key) || ""}
            change={(v) => draftChange(f.key, v)}
          />
        ))}
        <button className="ev-primary">
          {say("Apply filters", "تطبيق الفلاتر")}
        </button>
      </form>
      <div className="ev-layout">
        <Facets
          facets={facets}
          values={draft}
          change={draftChange}
          clear={() => {
            reset();
            setDraft(new URLSearchParams());
          }}
        />
        <section>
          <header className="ev-results">
            <strong>
              {say("All Events", "كل الفعاليات")}{" "}
              {q.data && "(" + filtered.length.toLocaleString(locale) + ")"}
            </strong>
            <select
              aria-label={say("Sort events", "ترتيب الفعاليات")}
              value={params.get("sort") || "date"}
              onChange={(e) => update("sort", e.target.value)}
            >
              <option value="date">
                {say("Sort by: Upcoming", "الترتيب: الأقرب")}
              </option>
              <option value="name">
                {say("Sort by: Name", "الترتيب: الاسم")}
              </option>
            </select>
          </header>
          {q.isPending || q.isError ? (
            <ReadState error={q.error} retry={q.refetch} />
          ) : (
            <>
              <div className="ev-cards">
                {filtered.slice((page - 1) * 6, page * 6).map((e) => (
                  <article key={e.id}>
                    <div
                      className="ev-thumb"
                      style={{ backgroundImage: "url(" + imageFor(e) + ")" }}
                    >
                      <Counter id={e.id} />
                    </div>
                    <div className="ev-card-copy">
                      <h2>{name(e)}</h2>
                      <span>
                        <MapPin />
                        {[local(e.venue_name_en, e.venue_name_ar), name(e.city)]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </span>
                      <span>
                        <CalendarDays />
                        {dates(e, locale) || "—"}
                      </span>
                      <Link
                        className="ev-outline"
                        to={"/events/" + encodeURIComponent(e.id)}
                        state={{
                          origin: loc.pathname + loc.search,
                          parent: loc.state,
                        }}
                      >
                        {say("View event", "عرض الفعالية")}{" "}
                        <ArrowRight size={15} />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
              {!filtered.length && (
                <p>{say("No matching events.", "لا توجد فعاليات مطابقة.")}</p>
              )}
              <footer className="ev-footer">
                {say("Showing", "عرض")}{" "}
                {filtered.length ? (page - 1) * 6 + 1 : 0}–
                {Math.min(page * 6, filtered.length)} / {filtered.length}
                <AdminPagination
                  page={page}
                  pages={pages}
                  onChange={(n) => update("page", String(n))}
                />
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
function EventDetail({ id }: { id: string }) {
  const text = useDiscoveryText(),
    { say, local, name, locale } = text;
  const { params, update, loc, reset } = useControls();
  const auth = useSession();
  const q = useQuery({
    ...discoveryQuery,
    queryKey: ["published-event", id],
    queryFn: ({ signal }) => discoveryApi.event(id, signal),
  });
  const jobs = useQuery({
    ...discoveryQuery,
    queryKey: ["event-openings", id, auth.kind, session.generation()],
    queryFn: ({ signal }) =>
      allPages((p) =>
        discoveryApi.jobs({ event_id: [id] }, p, signal, {
          sort: "latest",
          page_size: 16,
        }),
      ),
  });
  if (!q.data || q.isError)
    return (
      <div className="ev-page">
        <ReadState error={q.error} retry={q.refetch} />
      </div>
    );
  const e = q.data,
    rows = jobs.data || [],
    tab = params.get("tab") || "jobs";
  const search = params.get("search")?.trim().toLowerCase() || "";
  const fields = [
    ["category", say("Categories", "الفئات")],
    ["role", say("Exact role", "الدور المهني")],
    ["basis", say("Pay basis", "أساس الأجر")],
    ["schedule", say("Schedule", "الجدول")],
    ["status", say("Status", "الحالة")],
  ] as const;
  function facetValue(j: PublicJob, k: string) {
    switch (k) {
      case "role":
        return j.role.id;
      case "category":
        return j.category.id;
      case "basis":
        return j.compensation?.basis || "";
      case "schedule":
        return j.schedule_mode;
      default:
        return (
          j.application_status || (j.applications_are_open ? "open" : "closed")
        );
    }
  }
  const labels: Record<string, string> = {
    open: say("Open", "مفتوح"),
    closed: say("Closed", "مغلق"),
    paused: say("Paused", "متوقف مؤقتاً"),
    upcoming: say("Upcoming", "قريباً"),
    single_period: say("Single period", "فترة واحدة"),
    shift_based: say("Shifts", "ورديات"),
    per_hour: say("Hourly", "بالساعة"),
    per_day: say("Daily", "يومي"),
    per_shift: say("Per shift", "لكل وردية"),
    per_week: say("Weekly", "أسبوعي"),
    per_month: say("Monthly", "شهري"),
    per_assignment: say("Per assignment", "لكل تكليف"),
  };
  const facets = fields.map(([key, label]) => ({
    key,
    label,
    options: options(
      rows.map((j) => ({
        value: facetValue(j, key),
        label:
          key === "category"
            ? name(j.category)
            : key === "role"
              ? name(j.role)
              : labels[facetValue(j, key)] || say("Other", "أخرى"),
      })),
    ),
  }));
  const filtered = rows.filter(
    (j) =>
      fields.every(
        ([k]) => !params.get(k) || params.get(k) === facetValue(j, k),
      ) &&
      [j.title_en, j.title_ar, name(j.role), name(j.category)].some((v) =>
        v?.toLowerCase().includes(search),
      ),
  );
  if (params.get("sort") === "name")
    filtered.sort((a, b) =>
      local(a.title_en, a.title_ar).localeCompare(
        local(b.title_en, b.title_ar),
        locale,
      ),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 8)),
    page = Math.min(pages, Math.max(1, Number(params.get("page")) || 1));
  const venue = local(e.venue_name_en, e.venue_name_ar),
    mapQuery = [venue, name(e.city), name(e.region), name(e.country)]
      .filter(Boolean)
      .join(", ");
  const origin = loc.state?.origin || "/events";
  return (
    <div className="ev-page">
      <nav className="ev-crumb">
        <Link to="/">{say("Home", "الرئيسية")}</Link>
        <ChevronRight />
        <Link
          to={origin.startsWith("/events") ? origin : "/events"}
          state={loc.state?.parent}
        >
          {say("Events", "الفعاليات")}
        </Link>
        <ChevronRight />
        <b>{name(e)}</b>
        {!origin.startsWith("/events") && (
          <Link to={origin} state={loc.state?.parent}>
            {say("Back", "رجوع")}
          </Link>
        )}
      </nav>
      {photoHero(text, e)}
      <nav
        className="ev-tabs"
        aria-label={say("Event sections", "أقسام الفعالية")}
      >
        {[
          [
            "jobs",
            say("Jobs", "الوظائف") +
              (jobs.data
                ? " (" + rows.length.toLocaleString(locale) + ")"
                : ""),
          ],
          ["about", say("Event Details", "تفاصيل الفعالية")],
          ["location", say("Location", "الموقع")],
        ].map(([key, title]) => (
          <button
            key={key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => update("tab", key)}
          >
            {title}
          </button>
        ))}
        {tab === "location" && mapQuery && (
          <a
            className="ev-outline"
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(mapQuery)
            }
          >
            {say("View map", "عرض الخريطة")} <ExternalLink size={14} />
          </a>
        )}
      </nav>
      {tab === "about" ? (
        <section className="ev-panel">
          <h2>{say("About the Event", "عن الفعالية")}</h2>
          <p>
            {local(e.description_en, e.description_ar) ||
              say("No description available.", "الوصف غير متاح.")}
          </p>
        </section>
      ) : tab === "location" ? (
        <div className="ev-location">
          <section className="ev-panel">
            <h2>{say("Venue & Location", "المكان والموقع")}</h2>
            <dl>
              {(
                [
                  [MapPin, say("Venue", "المكان"), venue],
                  [MapIcon, say("City", "المدينة"), name(e.city)],
                  [MapIcon, say("Region", "المنطقة"), name(e.region)],
                  [Flag, say("Country", "الدولة"), name(e.country)],
                  [Clock, say("Timezone", "المنطقة الزمنية"), e.timezone],
                ] as const
              ).map(([I, label, value]) => {
                return (
                  <div key={String(label)}>
                    <dt>
                      <I size={18} />
                      {String(label)}
                    </dt>
                    <dd>{String(value || "—")}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
          {mapQuery && (
            <div className="ev-map">
              <iframe
                loading="lazy"
                title={say("Venue map", "خريطة الموقع")}
                src={
                  "https://maps.google.com/maps?output=embed&q=" +
                  encodeURIComponent(mapQuery)
                }
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="ev-bar">
            <label className="ev-search">
              <Search />
              <input
                value={params.get("search") || ""}
                onChange={(e) => update("search", e.target.value)}
                aria-label={say("Search jobs", "بحث الوظائف")}
                placeholder={say(
                  "Search by job title or keyword…",
                  "ابحث بالمسمى الوظيفي أو كلمة مفتاحية…",
                )}
              />
            </label>
            {[facets[1], facets[4]].map((f) => (
              <Picker
                key={f.key}
                facet={f}
                value={params.get(f.key) || ""}
                change={(v) => update(f.key, v)}
              />
            ))}
            <select
              value={params.get("sort") || "latest"}
              onChange={(e) => update("sort", e.target.value)}
              aria-label={say("Sort jobs", "ترتيب الوظائف")}
            >
              <option value="latest">
                {say("Sort by: Newest", "الترتيب: الأحدث")}
              </option>
              <option value="name">
                {say("Sort by: Name", "الترتيب: الاسم")}
              </option>
            </select>
          </div>
          <div className="ev-layout">
            <Facets
              facets={facets}
              values={params}
              change={update}
              clear={reset}
            />
            <section>
              {jobs.isPending || jobs.isError ? (
                <ReadState error={jobs.error} retry={jobs.refetch} />
              ) : (
                <>
                  <div className="ev-jobs">
                    {filtered.slice((page - 1) * 8, page * 8).map((j) => (
                      <ListingCard
                        key={j.id}
                        job={j}
                        eventDates={dates(e, locale)}
                      />
                    ))}
                  </div>
                  {!filtered.length && (
                    <p>{say("No matching jobs.", "لا توجد وظائف مطابقة.")}</p>
                  )}
                  {pages > 1 && (
                    <AdminPagination
                      page={page}
                      pages={pages}
                      onChange={(n) => update("page", String(n))}
                    />
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
export function PublicEvents() {
  const { id } = useParams();
  return id ? <EventDetail id={id} key={id} /> : <Directory />;
}

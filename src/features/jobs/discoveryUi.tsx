import { usePreferences } from "../../stores/preferences";
import { ApiError } from "../../api/client";
import type { PublicJob } from "../../api/discovery.api";
import { Button } from "../../components/ui/primitives";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, MapPin } from "lucide-react";

export function useDiscoveryText() {
  const { locale, t } = usePreferences();
  const say = (en: string, ar: string) => (locale === "ar" ? ar : en);
  const local = (en?: string | null, ar?: string | null) =>
    say(en || ar || "", ar || en || "");
  const name = (v?: { name_en: string; name_ar?: string | null } | null) =>
    local(v?.name_en, v?.name_ar);
  const when = (date: string | null | undefined, zone: string) =>
    date
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: zone,
        }).format(new Date(date))
      : "";
  const pay = (v: PublicJob["compensation"]) => {
    if (v?.amount == null) return "";
    const units: Record<string, string> = {
      per_hour: say("hour", "ساعة"),
      per_shift: say("shift", "وردية"),
      per_day: say("day", "يوم"),
      per_week: say("week", "أسبوع"),
      per_month: say("month", "شهر"),
      per_assignment: say("assignment", "مهمة"),
    };
    return [
      Number(v.amount).toLocaleString(locale),
      v.currency.code,
      v.basis && units[v.basis] ? "/ " + units[v.basis] : "",
    ]
      .filter(Boolean)
      .join(" ");
  };
  return { say, local, name, when, pay, t, locale };
}
export const discoveryQuery = {
  enabled: true,
  retry: (count: number, error: Error) =>
    count === 0 &&
    error instanceof ApiError &&
    error.code === "session_changed",
};
export function ReadState({
  error,
  retry,
}: {
  error?: Error | null;
  retry: () => void;
}) {
  const { say, t } = useDiscoveryText();
  if (!error) return <p role="status">{t("working")}</p>;
  return (
    <div role="alert">
      <p>
        {error instanceof ApiError && error.status === 404
          ? say(
              "This listing is no longer available.",
              "لم تعد هذه الفرصة متاحة.",
            )
          : say("Couldn’t load this information.", "تعذّر تحميل المعلومات.")}
      </p>
      <Button variant="secondary" onClick={retry}>
        {t("retry")}
      </Button>
    </div>
  );
}
export function Pages({
  page,
  total,
  change,
}: {
  page: number;
  total: number;
  change: (page: number) => void;
}) {
  const { say, locale } = useDiscoveryText();
  if (page > Math.max(1, total))
    return (
      <Button variant="secondary" onClick={() => change(1)}>
        {say("First page", "الصفحة الأولى")}
      </Button>
    );
  if (total <= 1) return null;
  return (
    <nav
      className="discovery-pages"
      aria-label={say("Result pages", "صفحات النتائج")}
    >
      <Button
        variant="secondary"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        {say("Previous", "السابق")}
      </Button>
      <span>
        {page.toLocaleString(locale)} / {total.toLocaleString(locale)}
      </span>
      <Button
        variant="secondary"
        disabled={page >= total}
        onClick={() => change(page + 1)}
      >
        {say("Next", "التالي")}
      </Button>
    </nav>
  );
}
export function ListingCard({ job, eventDates }: { job: PublicJob; eventDates?: string }) {
  const { local, say, name, when, pay, t, locale } = useDiscoveryText();
  const location = useLocation();
  const source = {
    origin: location.pathname + location.search,
    parent: location.state,
  };
  const status = job.application_status;
  const statusLabels = {
    open: say("Open", "مفتوح"),
    paused: say("Paused", "متوقف مؤقتاً"),
    upcoming: say("Upcoming", "قريباً"),
    closed: say("Closed", "مغلق"),
  };
  const compensation = pay(job.compensation);
  const secondaryTitle = locale === "ar" ? job.title_en : job.title_ar;
  const path = "/jobs/" + encodeURIComponent(job.id);
  return (
    <article className="job-card">
      <div className="job-card-top">
        <div className="job-card-meta-line">
          <span className="job-card-meta-start" dir="auto">
            <span className="job-category-dot" aria-hidden="true" />
            <span className="job-category-name">{name(job.category)}</span>
          </span>
          {status && (
            <span
              dir="auto"
              className={"discovery-card-status status-" + status}
            >
              {statusLabels[status]}
            </span>
          )}
        </div>
        <h2 className="job-card-titles">
          <Link className="job-card-title-primary" to={path} state={source}>
            {local(job.title_en, job.title_ar) || name(job.role)}
          </Link>
        </h2>
        {secondaryTitle &&
          secondaryTitle !== local(job.title_en, job.title_ar) && (
            <p
              className="job-card-title-secondary"
              lang={locale === "ar" ? "en" : "ar"}
            >
              {secondaryTitle}
            </p>
          )}
        {job.event && eventDates === undefined && (
          <Link state={source} to={"/events/" + job.event.id}>
            {name(job.event)}
          </Link>
        )}
        <div className="job-card-event-line job-card-logistics">
          {(local(job.venue_name_en, job.venue_name_ar) || name(job.city)) && (
            <span>
              <MapPin size={15} aria-hidden="true" />
              {[local(job.venue_name_en, job.venue_name_ar), name(job.city)]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          {!job.work_starts_at && eventDates && <span><CalendarDays size={15}/>{say("Event dates","تواريخ الفعالية")} · {eventDates}</span>}
          {job.work_starts_at && (
            <span>
              <CalendarDays size={15} aria-hidden="true" />
              <time dateTime={job.work_starts_at}>
                {when(job.work_starts_at, job.timezone)}
              </time>
            </span>
          )}
        </div>
      </div>
      <div className="job-card-footer">
        {compensation && (
          <strong className="job-pay-amount">{compensation}</strong>
        )}
        <Link
          className="job-apply-pill-btn"
          to={path}
          state={{ ...source, apply: job.applications_are_open }}
        >
          {job.applications_are_open
            ? t("applyNow")
            : say("View job", "عرض الوظيفة")}
        </Link>
      </div>
    </article>
  );
}

import { guestPreview } from "../../app/guestPreview";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  House,
  ChevronRight,
  Bookmark,
  CalendarDays,
  Coins,
  MapPin,
  Send,
} from "lucide-react";
import { discoveryApi, type Named } from "../../api/discovery.api";
import { Button, Dialog } from "../../components/ui/primitives";
import { getSafeNext } from "../../lib/safeNext";
import { session, useSession } from "../../stores/session";
import { discoveryQuery, ReadState, useDiscoveryText } from "./discoveryUi";

const returnKey = (id: string) =>
  (guestPreview ? "preview." : "") + "discovery-return:" + id;

function ApplyDialog({
  id,
  role,
  source,
  onClose,
}: {
  id: string;
  role: Named;
  source: string;
  onClose: () => void;
}) {
  const { say, t } = useDiscoveryText(),
    auth = useSession();
  const signedIn =
    auth.kind === "access" ||
    (guestPreview && source.startsWith("/jobs-signed-in"));
  const check = useQuery({
    ...discoveryQuery,
    enabled: signedIn,
    queryKey: ["job-eligibility", session.generation(), id],
    staleTime: 0,
    queryFn: ({ signal }) => discoveryApi.eligibility(id, signal),
  });
  const result = check.data;
  const next = "?next=" + encodeURIComponent("/jobs/" + id);
  return (
    <Dialog
      open
      title={say("Application eligibility", "أهلية التقديم")}
      onClose={onClose}
    >
      {signedIn ? (
        check.isFetching || !result || check.isError ? (
          <ReadState error={check.error} retry={check.refetch} />
        ) : (
          <div className="discovery-stack">
            {result.code === "already_applied" && result.application_id ? (
              <Link
                className="button button-primary"
                to={"/applications/" + result.application_id}
              >
                {say("View application", "عرض الطلب")}
              </Link>
            ) : (
              result.code === "eligible" &&
              result.can_apply && (
                <Link
                  className="button button-primary"
                  state={{ origin: source }}
                  to={"/jobs/" + id + "/apply"}
                >
                  {result.application_id
                    ? say("Continue application", "متابعة الطلب")
                    : say("Start application", "بدء الطلب")}
                </Link>
              )
            )}
            <p>{result.message}</p>
            {result.code === "job_role_required" && (
              <Link
                to="/profile/reviews"
                onClick={() =>
                  getSafeNext(
                    "?next=" + encodeURIComponent("/jobs/" + id + "/apply"),
                  )
                }
                state={{
                  addRole: result.taxonomy_role_id === role.id ? role : null,
                }}
              >
                {say("Add occupational role", "إضافة الدور المهني")}
              </Link>
            )}
            {result.code === "profile_incomplete" && (
              <Link
                to="/start"
                onClick={() =>
                  getSafeNext(
                    "?next=" + encodeURIComponent("/jobs/" + id + "/apply"),
                  )
                }
              >
                {say("Complete your profile", "أكمل ملفك الشخصي")}
              </Link>
            )}
          </div>
        )
      ) : (
        <div className="discovery-stack">
          <p>
            {say(
              "Sign in to check whether you can apply for this job.",
              "سجّل الدخول للتحقق من أهليتك للتقديم على هذه الوظيفة.",
            )}
          </p>
          <div className="discovery-links">
            {[
              ["/login", t("signin")],
              ["/register", t("signUpAction")],
            ].map(([path, label]) => (
              <Link
                key={path}
                to={path + next}
                onClick={() => {
                  getSafeNext(next);
                  try {
                    sessionStorage.setItem(returnKey(id), source);
                  } catch {
                    /* Storage is optional. */
                  }
                }}
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Job({
  id,
  sample,
  readOnly = false,
}: {
  id: string;
  readOnly?: boolean;
  sample?: Awaited<ReturnType<typeof discoveryApi.job>>;
}) {
  const { say, name, local, when, pay, t, locale } = useDiscoveryText();
  const location = useLocation();
  const [authSource] = useState(() => {
    try {
      return sessionStorage.getItem(returnKey(id));
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.removeItem(returnKey(id));
    } catch {
      /* Storage is optional. */
    }
  }, [id]);
  const from = location.state?.origin || authSource;
  const source =
    typeof from === "string" &&
    /^\/(?:jobs(?:-signed-(?:in|out))?|events(?:\/[\w-]+)?)(?:\?[^#]*)?$/.test(
      from,
    )
      ? from
      : "/jobs";
  const bookmarkKey =
    (guestPreview ? "matloob.preview.saved-job." : "matloob.saved-job.") + id;
  const [saved, setSaved] = useState(() => {
    try {
      return localStorage.getItem(bookmarkKey) === "1";
    } catch {
      return false;
    }
  });
  function toggleSaved() {
    try {
      if (saved) localStorage.removeItem(bookmarkKey);
      else localStorage.setItem(bookmarkKey, "1");
    } catch {
      /* Keep the toggle usable when browser storage is unavailable. */
    }
    setSaved(!saved);
  }
  const [apply, setApply] = useState(
    location.state?.apply === true || !!authSource,
  );
  const query = useQuery({
    ...discoveryQuery,
    enabled: !sample,
    queryKey: ["published-job", id],
    queryFn: ({ signal }) => discoveryApi.job(id, signal),
  });
  const job = sample ?? query.data;
  const viewerSession = useSession();
  const closedCheck = useQuery({
    ...discoveryQuery,
    queryKey: ["job-eligibility", session.generation(), id],
    enabled:
      !sample &&
      !!job &&
      !job.applications_are_open &&
      (viewerSession.kind === "access" ||
        (guestPreview && source.startsWith("/jobs-signed-in"))),
    queryFn: ({ signal }) => discoveryApi.eligibility(id, signal),
  });
  const back = (
    <Link className="job-back-link" to={source} state={location.state?.parent}>
      <ArrowLeft size={16} />
      {source.startsWith("/events")
        ? say("Back to event", "العودة إلى الفعالية")
        : say("All jobs", "جميع الوظائف")}
    </Link>
  );
  if (!job || query.isError)
    return (
      <div className="discovery-events">
        {back}
        <Link to="/applications">{say("My applications", "طلباتي")}</Link>
        <ReadState error={query.error} retry={query.refetch} />
      </div>
    );
  const paragraphs = [
    [say("Overview", "نبذة"), local(job.overview_en, job.overview_ar)],
    [
      say("Responsibilities", "المسؤوليات"),
      local(job.responsibilities_en, job.responsibilities_ar),
    ],
    [
      say("Required abilities", "القدرات المطلوبة"),
      local(job.required_abilities_en, job.required_abilities_ar),
    ],
    [
      say("Preferred candidate", "المرشح المفضل"),
      local(job.preferred_candidate_en, job.preferred_candidate_ar),
    ],
    [
      say("Credentials", "المؤهلات"),
      local(job.credential_requirements_en, job.credential_requirements_ar),
    ],
    [
      say("Additional requirements", "متطلبات إضافية"),
      local(job.additional_requirements_en, job.additional_requirements_ar),
    ],
  ].filter(([, value]) => value);
  const min = job.minimum_experience_years?.toLocaleString(locale);
  const max = job.maximum_experience_years?.toLocaleString(locale);
  const experience =
    min && max
      ? say(`${min}–${max} years`, `${min}–${max} سنة`)
      : min
        ? say(`${min}+ years`, `${min} سنة فأكثر`)
        : max
          ? say(`Up to ${max} years`, `حتى ${max} سنة`)
          : "";
  const criteria = [
    [say("Event type", "نوع الفعالية"), name(job.event_type)],
    [say("Experience level", "مستوى الخبرة"), name(job.experience_level)],
    [say("Experience", "الخبرة"), experience],
    [
      job.gender_is_strict
        ? say("Required gender", "الجنس المطلوب")
        : say("Preferred gender", "الجنس المفضل"),
      job.gender_preference &&
        (job.gender_preference === "Male"
          ? say("Male", "ذكر")
          : say("Female", "أنثى")),
    ],
    [
      job.nationality_is_strict
        ? say("Required nationality", "الجنسية المطلوبة")
        : say("Preferred nationality", "الجنسية المفضلة"),
      job.nationalities.map(name).join(say(", ", "، ")),
    ],
  ].filter(([, v]) => v);
  const zone = job.timezone,
    timestamp = (value?: string | null) => when(value, zone);
  const venue = [
    local(job.venue_name_en, job.venue_name_ar),
    name(job.city),
    name(job.region),
    name(job.country),
  ]
    .filter(Boolean)
    .join(" · ");
  const shifts = job.shifts
    .map((shift) => ({
      ...shift,
      occurrences: shift.occurrences.filter((o) => o.status !== "cancelled"),
    }))
    .filter((shift) => shift.occurrences.length);
  const title = local(job.title_en, job.title_ar) || name(job.role);
  const venueName = local(job.venue_name_en, job.venue_name_ar);
  criteria.push(
    ...[
      [say("Venue", "المكان"), venueName],
      [say("Timezone", "المنطقة الزمنية"), zone],
    ].filter(([, value]) => value),
  );
  const address = [
    [say("Country", "الدولة"), name(job.country)],
    [say("Region", "المنطقة"), name(job.region)],
    [say("City", "المدينة"), name(job.city)],
    [say("Venue", "المكان"), venueName],
    [
      say("Directions", "إرشادات الوصول"),
      local(job.location_details_en, job.location_details_ar),
    ],
  ].filter(([, value]) => value);
  const day = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    dateStyle: "short",
  });
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
  });
  const schedules =
    job.schedule_mode === "single_period"
      ? [
          {
            id: "single",
            title: say("Single shift", "وردية واحدة"),
            columns: [say("Starts", "البداية"), say("Ends", "النهاية")],
            rows: [
              {
                id: "period",
                cells: [
                  timestamp(job.work_starts_at) || "—",
                  timestamp(job.work_ends_at) || "—",
                ],
              },
            ],
          },
        ]
      : shifts.map((shift) => ({
          id: shift.id,
          title: name(shift),
          columns: [
            say("Date", "التاريخ"),
            say("Time", "الوقت"),
            say("Break (min)", "استراحة (د)"),
          ],
          rows: shift.occurrences.map((o) => {
            const start = new Date(o.starts_at),
              end = new Date(o.ends_at);
            const endLabel =
              day.format(start) === day.format(end)
                ? clock.format(end)
                : timestamp(o.ends_at);
            return {
              id: o.id,
              cells: [
                day.format(start),
                clock.format(start) + " – " + endLabel,
                o.break_minutes.toLocaleString(locale),
              ],
            };
          }),
        }));
  return (
    <div className="opportunity">
      <nav
        className="opportunity-trail"
        aria-label={say("Breadcrumb", "مسار التنقل")}
      >
        <Link to="/" aria-label={say("Home", "الرئيسية")}>
          <House size={16} />
        </Link>
        <ChevronRight aria-hidden="true" size={14} />
        <Link to={source} state={location.state?.parent}>
          {source.startsWith("/events")
            ? say("Event jobs", "وظائف الفعالية")
            : say("Find Jobs", "البحث عن وظائف")}
        </Link>
        {job.event && !source.startsWith("/events/") && (
          <>
            <ChevronRight aria-hidden="true" size={14} />
            <Link
              state={{ origin: source, parent: location.state?.parent }}
              to={sample ? "/events" : "/events/" + job.event.id}
            >
              {say("Event Jobs", "وظائف الفعالية")}
            </Link>
          </>
        )}
        <ChevronRight aria-hidden="true" size={14} />
        <span aria-current="page">{title}</span>
      </nav>
      <header className="jobs-hero-banner opportunity-hero">
        <div className="jobs-hero-content">
          {job.event_type && (
            <span className="opportunity-type">
              <CalendarDays size={15} />
              {name(job.event_type)}
            </span>
          )}
          <h1>{title}</h1>
          <div className="opportunity-meta">
            {job.event && (
              <Link
                state={{ origin: source, parent: location.state?.parent }}
                to={sample ? "/events" : "/events/" + job.event.id}
              >
                <CalendarDays size={17} />
                {name(job.event)}
              </Link>
            )}
            {(job.city || job.country) && (
              <span>
                <MapPin size={17} />
                {[name(job.city), name(job.country)]
                  .filter(Boolean)
                  .join(say(", ", "، "))}
              </span>
            )}
          </div>
        </div>
      </header>
      <div className="opportunity-columns">
        <article className="opportunity-card opportunity-description">
          <h2>{say("Job description", "الوصف الوظيفي")}</h2>
          {paragraphs.map(([label, value]) => (
            <section key={label}>
              <h3>{label}</h3>
              {value
                .split("\n")
                .filter(Boolean)
                .every((line) => /^[•*-]\s/.test(line)) ? (
                <ul className="opportunity-bullets">
                  {value
                    .split("\n")
                    .filter(Boolean)
                    .map((line, i) => (
                      <li key={i}>{line.slice(2)}</li>
                    ))}
                </ul>
              ) : (
                <p className="discovery-prose">{value}</p>
              )}
            </section>
          ))}
          {!!job.skills.length && (
            <section>
              <h3>{say("Skills", "المهارات")}</h3>
              <ul className="job-skill-tags">
                {job.skills.map((skill) => (
                  <li className="job-skill-tag" key={skill.id}>
                    {name(skill)}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h3>{say("Work schedule", "جدول العمل")}</h3>
            <p>
              {say("Local time", "التوقيت المحلي")} · {zone}
            </p>
            {schedules.length ? (
              <div className="opportunity-shifts">
                {schedules.map((schedule) => (
                  <div key={schedule.id} className="opportunity-shift">
                    <table>
                      <caption>{schedule.title}</caption>
                      <thead>
                        <tr>
                          {schedule.columns.map((label) => (
                            <th scope="col" key={label}>
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {schedule.rows.map((row) => (
                          <tr key={row.id}>
                            {row.cells.map((cell, index) => (
                              <td key={schedule.columns[index]}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            ) : (
              <p>{say("No scheduled shifts.", "لا توجد ورديات مجدولة.")}</p>
            )}
          </section>
        </article>
        <aside className="opportunity-side">
          <section
            className="opportunity-card opportunity-offer"
            aria-label={say("Application details", "تفاصيل التقديم")}
          >
            {job.compensation?.amount != null && (
              <div className="opportunity-stat">
                <Coins />
                <div>
                  <span>{say("Salary", "الأجر")}</span>
                  <strong>{pay(job.compensation)}</strong>
                </div>
              </div>
            )}
            {job.application_deadline_at && (
              <div className="opportunity-stat">
                <CalendarDays />
                <div>
                  <span>{say("Application deadline", "آخر موعد للتقديم")}</span>
                  <strong>{timestamp(job.application_deadline_at)}</strong>
                </div>
              </div>
            )}
            <Button
              disabled={
                readOnly ||
                (!job.applications_are_open &&
                  !closedCheck.data?.application_id)
              }
              onClick={() => setApply(true)}
            >
              <Send size={17} />
              {!job.applications_are_open && closedCheck.data?.application_id
                ? say("View application", "عرض الطلب")
                : t("applyNow")}
            </Button>
            <Button
              variant="secondary"
              aria-pressed={saved}
              disabled={readOnly}
              onClick={toggleSaved}
            >
              <Bookmark size={17} fill={saved ? "currentColor" : "none"} />
              {saved
                ? say("Job saved", "تم حفظ الوظيفة")
                : say("Save job", "حفظ الوظيفة")}
            </Button>
          </section>
          {[
            {
              heading: say("Job at a glance", "لمحة عن الوظيفة"),
              facts: criteria,
            },
            { heading: say("Location", "الموقع"), facts: address },
          ].map(({ heading, facts }, index) => {
            return (
              facts.length > 0 && (
                <section className="opportunity-card" key={heading}>
                  <h2>{heading}</h2>
                  <dl className="opportunity-facts">
                    {facts.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {index === 1 && venueName && (
                    <iframe
                      className="opportunity-map"
                      title={say("Venue map", "خريطة المكان")}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      src={
                        "https://maps.google.com/maps?output=embed&q=" +
                        encodeURIComponent(venue) +
                        "&hl=" +
                        locale
                      }
                    />
                  )}
                </section>
              )
            );
          })}
        </aside>
      </div>
      {apply && sample && (
        <Dialog open title={t("applyNow")} onClose={() => setApply(false)}>
          <p>
            {say(
              "This is a sample opportunity. Browse published jobs to apply.",
              "هذه فرصة تجريبية. تصفّح الوظائف المنشورة للتقديم.",
            )}
          </p>
          <Link to="/jobs">{say("Find Jobs", "البحث عن وظائف")}</Link>
        </Dialog>
      )}
      {apply &&
        !sample &&
        (job.applications_are_open || closedCheck.data?.application_id) && (
          <ApplyDialog
            source={source}
            id={id}
            role={job.role}
            onClose={() => setApply(false)}
          />
        )}
    </div>
  );
}
export function PublicJobDetail({
  sample,
  readOnly = false,
}: {
  readOnly?: boolean;
  sample?: Awaited<ReturnType<typeof discoveryApi.job>>;
}) {
  const { id } = useParams();
  if (sample)
    return (
      <Job readOnly={readOnly} key={sample.id} id={sample.id} sample={sample} />
    );
  return id ? <Job key={id} id={id} /> : null;
}

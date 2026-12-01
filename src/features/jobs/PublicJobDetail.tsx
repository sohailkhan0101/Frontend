import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Share2 } from "lucide-react";
import { discoveryApi, type Named } from "../../api/discovery.api";
import { Button, Dialog } from "../../components/ui/primitives";
import { getSafeNext } from "../../lib/safeNext";
import { session, useSession } from "../../stores/session";
import { discoveryQuery, ReadState, useDiscoveryText } from "./discoveryUi";

function ApplyDialog({
  id,
  role,
  onClose,
}: {
  id: string;
  role: Named;
  onClose: () => void;
}) {
  const { say, t } = useDiscoveryText(),
    auth = useSession();
  const signedIn = auth.kind === "access";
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
            <strong>
              {result.application_id
                ? say(
                    "You already have an application for this job.",
                    "لديك طلب سابق لهذه الوظيفة.",
                  )
                : result.can_apply
                  ? say("You’re eligible to apply.", "أنت مؤهل للتقديم.")
                  : say("You can’t apply yet.", "لا يمكنك التقديم حالياً.")}
            </strong>
            <p>{result.message}</p>
            {result.code === "job_role_required" && (
              <Link
                to="/profile/reviews"
                state={{
                  addRole: result.taxonomy_role_id === role.id ? role : null,
                }}
              >
                {say("Add occupational role", "إضافة الدور المهني")}
              </Link>
            )}
            {result.code === "profile_incomplete" && (
              <Link to="/start">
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
                onClick={() => getSafeNext(next)}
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

function Job({ id }: { id: string }) {
  const { say, name, local, when, pay, t, locale } = useDiscoveryText();
  const location = useLocation();
  const [shareMessage, setShareMessage] = useState("");
  const [apply, setApply] = useState(location.state?.apply === true);
  const query = useQuery({
    ...discoveryQuery,
    queryKey: ["published-job", id],
    queryFn: ({ signal }) => discoveryApi.job(id, signal),
  });
  const job = query.data;
  const back = (
    <Link
      className="job-back-link"
      to={
        location.state?.jobsSearch
          ? "/jobs" + location.state.jobsSearch
          : "/jobs"
      }
    >
      <ArrowLeft size={16} />
      {say("All jobs", "جميع الوظائف")}
    </Link>
  );
  if (!job || query.isError)
    return (
      <div className="discovery-events">
        {back}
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
  const criteria = [
    [say("Experience level", "مستوى الخبرة"), name(job.experience_level)],
    [
      say("Minimum years of experience", "الحد الأدنى لسنوات الخبرة"),
      job.minimum_experience_years?.toLocaleString(locale),
    ],
    [
      say("Maximum years of experience", "الحد الأقصى لسنوات الخبرة"),
      job.maximum_experience_years?.toLocaleString(locale),
    ],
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
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMessage(t("linkCopied"));
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setShareMessage(
          say(
            "Copy the link from your address bar.",
            "انسخ الرابط من شريط العنوان.",
          ),
        );
    }
  }
  return (
    <div className="job-detail-page">
      <header className="job-detail-header-card">
        <div className="job-detail-header-inner">
          <div className="job-detail-top-bar">
            {back}
            <Button variant="secondary" onClick={() => void share()}>
              <Share2 size={16} />
              {t("shareJob")}
            </Button>
          </div>
          {shareMessage && <p role="status">{shareMessage}</p>}
          <div className="job-detail-titles">
            <p>
              {[name(job.industry), name(job.category), name(job.subcategory)]
                .filter(Boolean)
                .join(" / ")}
            </p>
            <h1>{title}</h1>
            {title !== name(job.role) && <p>{name(job.role)}</p>}
          </div>
          {job.event && (
            <Link to={"/events/" + job.event.id}>
              {[name(job.event), name(job.event_type)]
                .filter(Boolean)
                .join(" · ")}
            </Link>
          )}
        </div>
      </header>
      <div className="job-detail-layout">
        <div className="job-detail-main-col">
          {paragraphs.map(([label, value]) => (
            <section className="job-section-card" key={label}>
              <h2 className="job-section-heading">{label}</h2>
              <p className="discovery-prose">{value}</p>
            </section>
          ))}
          {(criteria.length > 0 || job.skills.length > 0) && (
            <section className="job-section-card">
              <h2 className="job-section-heading">
                {say("Candidate requirements", "متطلبات المرشح")}
              </h2>
              <dl className="discovery-facts">
                {criteria.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {job.skills.length > 0 && (
                <>
                  <h3>{say("Skills", "المهارات")}</h3>
                  <ul className="job-skill-tags">
                    {job.skills.map((skill) => (
                      <li className="job-skill-tag" key={skill.id}>
                        {name(skill)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
          <section className="job-section-card">
            <h2 className="job-section-heading">
              {say("Work schedule", "جدول العمل")}
            </h2>
            <p>{zone}</p>
            {job.schedule_mode === "single_period" ? (
              <>
                <p>
                  {[timestamp(job.work_starts_at), timestamp(job.work_ends_at)]
                    .filter(Boolean)
                    .join(" – ")}
                </p>
                {job.headcount_required != null && (
                  <p>
                    {say("Positions", "عدد الشواغر")} ·{" "}
                    {job.headcount_required.toLocaleString(locale)}
                  </p>
                )}
              </>
            ) : shifts.length ? (
              shifts.map((s) => (
                <div className="discovery-stack" key={s.id}>
                  <h3>{name(s)}</h3>
                  {local(s.instructions_en, s.instructions_ar) && (
                    <p>{local(s.instructions_en, s.instructions_ar)}</p>
                  )}
                  <ul className="job-bullets-list">
                    {s.occurrences.map((o) => (
                      <li key={o.id}>
                        {timestamp(o.starts_at)} – {timestamp(o.ends_at)}
                        <br />
                        {say("Positions", "عدد الشواغر")} ·{" "}
                        {o.headcount_required.toLocaleString(locale)} ·{" "}
                        {say("Break (minutes)", "الاستراحة (دقائق)")} ·{" "}
                        {o.break_minutes.toLocaleString(locale)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              <p>{say("No scheduled shifts.", "لا توجد ورديات مجدولة.")}</p>
            )}
          </section>
          {venue && (
            <section className="job-section-card">
              <h2 className="job-section-heading">
                {say("Location", "الموقع")}
              </h2>
              <p>{venue}</p>
              <p className="discovery-prose">
                {local(job.location_details_en, job.location_details_ar)}
              </p>
            </section>
          )}
        </div>
        <aside className="job-sticky-sidebar">
          <section className="job-side-card">
            <h2>
              {job.applications_are_open
                ? say("Applications open", "التقديم مفتوح")
                : say("Applications closed", "التقديم مغلق")}
            </h2>
            <dl className="discovery-facts">
              {[
                [say("Compensation", "الأجر"), pay(job.compensation)],
                [
                  say("Applications open", "بداية التقديم"),
                  timestamp(job.applications_open_at),
                ],
                [
                  say("Application deadline", "آخر موعد للتقديم"),
                  timestamp(job.application_deadline_at),
                ],
              ]
                .filter(([, v]) => v)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
            {job.applications_are_open && (
              <Button onClick={() => setApply(true)}>{t("applyNow")}</Button>
            )}
          </section>
        </aside>
      </div>
      {apply && job.applications_are_open && (
        <ApplyDialog id={id} role={job.role} onClose={() => setApply(false)} />
      )}
    </div>
  );
}
export function PublicJobDetail() {
  const { id } = useParams();
  return id ? <Job key={id} id={id} /> : null;
}

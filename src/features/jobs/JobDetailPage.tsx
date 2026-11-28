import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  Info,
  Lock,
  MapPin,
  Share2,
  Sparkles,
  Users,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { Job } from "../../types/jobs";
import { usePreferences } from "../../stores/preferences";
import {
  Button,
  Badge,
  Alert,
  Skeleton,
} from "../../components/ui/primitives";
import { BannerSilkRibbons } from "./SilkRibbons";
import { ApplyGateDialog } from "./ApplyGateDialog";
import { JobCard } from "./JobCard";
import { CLIENT_CONFIG } from "./clientConfig";
import { guestPreview } from "../../app/guestPreview";
import { SAMPLE_JOBS } from "../../development/fixtures/jobs";
import { JOBS_HOME } from "../onboarding/routing";
import { getCategoryByCode, categoryName } from "./jobCategories";
import { getCategoryTintStyle } from "../../utils/category-tint";

export interface JobDetailPageProps {
  /** Optional job item override (for preview or direct rendering) */
  job?: Job | null;
  /** Optional visual state override (e.g. "loading" | "not_found" | "closed") */
  visualState?: "default" | "loading" | "not_found" | "closed";
}

export function JobDetailPage({
  job: propJob,
  visualState = "default",
}: JobDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { t, locale } = usePreferences();
  const navigate = useNavigate();

  // Preserved filter return target
  const fromCategory =
    searchParams.get("category") || (location.state as { fromCategory?: string } | null)?.fromCategory;
  const backToJobsUrl = fromCategory
    ? `/jobs?category=${encodeURIComponent(fromCategory)}`
    : JOBS_HOME;

  // Find job from fixtures by ID if not passed via props
  const resolvedJob = useMemo(() => {
    if (propJob) return propJob;
    if (!id) return SAMPLE_JOBS[0];
    return SAMPLE_JOBS.find((j) => j.id === id || j.slug === id) || null;
  }, [id, propJob]);

  const [gateOpen, setGateOpen] = useState(false);
  const [gateVariant, setGateVariant] = useState<"apply" | "save">("apply");
  const [activeJobForGate, setActiveJobForGate] = useState<Job | null>(null);
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());
  const [isSaved, setIsSaved] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [expandedRoles, setExpandedRoles] = useState(false);

  // Dynamic SEO title & meta description updates
  useEffect(() => {
    if (!resolvedJob) return;
    const titleText =
      locale === "ar" ? resolvedJob.titleAr : resolvedJob.titleEn;
    const descText =
      locale === "ar" ? resolvedJob.overviewAr : resolvedJob.overviewEn;

    document.title = `${titleText} · Matloob | مطلوب`;

    let meta = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = descText.slice(0, 160);

    return () => {
      document.title = "Matloob · مطلوب";
    };
  }, [locale, resolvedJob]);

  // Share action with navigator.share or clipboard fallback
  const handleShare = async () => {
    const shareData = {
      title: resolvedJob ? (locale === "ar" ? resolvedJob.titleAr : resolvedJob.titleEn) : "Matloob",
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        /* Fallback if user dismissed */
      }
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 3000);
    } catch {
      /* ignore */
    }
  };

  const handleApply = (targetJob?: Job) => {
    setActiveJobForGate(targetJob || resolvedJob);
    setGateVariant("apply");
    setGateOpen(true);
  };

  const handleSave = (targetJob?: Job) => {
    const jobToSave = targetJob || resolvedJob;
    if (!targetJob) {
      setIsSaved((prev) => !prev);
    } else {
      setSavedJobIds((prev) => {
        const next = new Set(prev);
        if (next.has(targetJob.id)) {
          next.delete(targetJob.id);
        } else {
          next.add(targetJob.id);
        }
        return next;
      });
    }
    if (!guestPreview) {
      setActiveJobForGate(jobToSave);
      setGateVariant("save");
      setGateOpen(true);
    }
  };

  const handleCardApply = (cardJob: Job) => {
    handleApply(cardJob);
  };

  const handleCardSave = (cardJob: Job) => {
    handleSave(cardJob);
  };

  // Other roles at the same event (active/open jobs)
  const moreRolesAtEvent = useMemo(() => {
    if (!resolvedJob) return [];
    return SAMPLE_JOBS.filter(
      (j) => j.event.id === resolvedJob.event.id && j.id !== resolvedJob.id && j.status === "open",
    );
  }, [resolvedJob]);

  const visibleMoreRoles = useMemo(() => {
    if (expandedRoles || moreRolesAtEvent.length <= 6) {
      return moreRolesAtEvent;
    }
    return moreRolesAtEvent.slice(0, 6);
  }, [moreRolesAtEvent, expandedRoles]);

  // Loading state
  if (visualState === "loading") {
    return (
      <div className="job-detail-page">
        <div className="job-detail-header-card">
          <div className="job-detail-header-inner">
            <Skeleton />
            <Skeleton />
          </div>
        </div>
      </div>
    );
  }

  // Not found state
  if (!resolvedJob || visualState === "not_found") {
    return (
      <div className="job-detail-page" style={{ padding: "64px 24px", maxWidth: 600, marginInline: "auto" }}>
        <Alert tone="error">
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t("jobNotFoundTitle")}</h2>
          <p style={{ marginBottom: 16 }}>{t("jobNotFoundBody")}</p>
          <Button variant="primary" onClick={() => navigate(JOBS_HOME)}>
            {t("backToJobs")}
          </Button>
        </Alert>
      </div>
    );
  }

  const isClosed = resolvedJob.status === "closed" || visualState === "closed";
  const primaryTitle = locale === "ar" ? resolvedJob.titleAr : resolvedJob.titleEn;
  const secondaryTitle = locale === "ar" ? resolvedJob.titleEn : resolvedJob.titleAr;
  const category = getCategoryByCode(resolvedJob.categoryCode);
  const localizedCategoryName = categoryName(category, locale);
  const categoryTintStyle = getCategoryTintStyle(resolvedJob.categoryCode) as React.CSSProperties;
  const eventName = locale === "ar" ? resolvedJob.event.nameAr : resolvedJob.event.nameEn;
  const industryName = locale === "ar" ? resolvedJob.industryAr : resolvedJob.industryEn;
  const roleName = locale === "ar" ? resolvedJob.roleAr : resolvedJob.roleEn;
  const cityName = locale === "ar" ? resolvedJob.cityAr : resolvedJob.cityEn;
  const regionName = locale === "ar" ? resolvedJob.regionAr : resolvedJob.regionEn;
  const countryName = locale === "ar" ? resolvedJob.countryAr : resolvedJob.countryEn;

  return (
    <div className="job-detail-page">
      {/* Header Banner */}
      <section className="job-detail-header-card">
        <BannerSilkRibbons />
        <div className="job-detail-header-inner">
          <div className="job-detail-top-bar">
            {/* Back link */}
            <button
              type="button"
              className="job-back-link"
              onClick={() => navigate(backToJobsUrl)}
            >
              <ArrowLeft size={16} className="directional" />
              <span>{t("backToJobs")}</span>
            </button>

            {/* Share button */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {copiedToast && (
                <span
                  style={{
                    fontSize: 12,
                    color: "var(--success)",
                    background: "var(--success-bg)",
                    padding: "4px 10px",
                    borderRadius: 6,
                  }}
                >
                  {t("linkCopied")}
                </span>
              )}
              <Button variant="secondary" onClick={handleShare} aria-label={t("shareJob")}>
                <Share2 size={16} style={{ marginInlineEnd: 6 }} />
                <span>{t("shareJob")}</span>
              </Button>
            </div>
          </div>

          {/* Bilingual Titles */}
          <div className="job-detail-titles">
            <h1 lang={locale === "ar" ? "ar" : "en"}>{primaryTitle}</h1>
            <span
              className="job-detail-subtitle-ar"
              lang={locale === "ar" ? "en" : "ar"}
            >
              {secondaryTitle}
            </span>
          </div>

          {/* Meta Badges */}
          <div className="job-detail-badges-row">
            <span
              className="job-category-tag"
              style={{
                ...categoryTintStyle,
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 10px",
                borderRadius: 6,
                fontWeight: 600,
                fontSize: 12,
                backgroundColor: "var(--t-bg)",
                color: "var(--t-text)",
                border: "1px solid var(--t-border)",
              }}
            >
              {localizedCategoryName}
            </span>
            <Badge tone="neutral">{roleName}</Badge>
            <Badge tone="neutral">{industryName}</Badge>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 13,
                color: "var(--secondary)",
                padding: "2px 8px",
              }}
            >
              <Sparkles size={14} className="directional" />
              <span>{eventName}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Two Column Layout on Desktop */}
      <div className="job-detail-layout">
        {/* Left Column: Job Description and Requirements */}
        <div className="job-detail-main-col">
          {/* Closed Job Alert Banner */}
          {isClosed && (
            <Alert tone="warning">
              <h3 style={{ fontSize: 16, marginBottom: 4 }}>{t("jobClosedTitle")}</h3>
              <p style={{ marginBottom: 12 }}>{t("jobClosedBody")}</p>
              <Button variant="secondary" onClick={() => navigate(JOBS_HOME)}>
                {t("browseSimilarJobs")}
              </Button>
            </Alert>
          )}

          {/* About this job */}
          <section className="job-section-card" aria-labelledby="section-about">
            <h2 id="section-about" className="job-section-heading">
              {t("aboutThisJob")}
            </h2>
            <p style={{ lineHeight: 1.7, color: "var(--text)" }}>
              {locale === "ar" ? resolvedJob.overviewAr : resolvedJob.overviewEn}
            </p>

            {/* Responsibilities */}
            <div style={{ marginTop: 8 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>
                {t("responsibilities")}
              </h3>
              <ul className="job-bullets-list">
                {(locale === "ar"
                  ? resolvedJob.responsibilitiesAr
                  : resolvedJob.responsibilitiesEn
                ).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            {/* Key Strengths / Required Skills */}
            <div style={{ marginTop: 12 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>
                {t("requiredSkills")}
              </h3>
              <div className="job-skill-tags">
                {(locale === "ar"
                  ? resolvedJob.requiredSkillsAr
                  : resolvedJob.requiredSkillsEn
                ).map((s, i) => (
                  <span key={i} className="job-skill-tag">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            {/* Preferred Candidate */}
            <div style={{ marginTop: 8 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                {t("preferredCandidate")}
              </h3>
              <p style={{ fontSize: 13, color: "var(--secondary)", lineHeight: 1.6 }}>
                {locale === "ar"
                  ? resolvedJob.preferredCandidateAr
                  : resolvedJob.preferredCandidateEn}
              </p>
            </div>

            {/* Category Field in About card */}
            <div
              style={{
                marginTop: 16,
                paddingTop: 12,
                borderTop: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 13,
              }}
            >
              <strong style={{ color: "var(--muted)", minWidth: 80 }}>
                {t("categoryFieldLabel")}:
              </strong>
              <span
                className="job-category-tag"
                style={{
                  ...categoryTintStyle,
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "3px 9px",
                  borderRadius: 6,
                  fontWeight: 600,
                  fontSize: 12,
                  backgroundColor: "var(--t-bg)",
                  color: "var(--t-text)",
                  border: "1px solid var(--t-border)",
                }}
              >
                {localizedCategoryName}
              </span>
            </div>
          </section>

          {/* Requirements & Preferences */}
          <section className="job-section-card" aria-labelledby="section-reqs">
            <h2 id="section-reqs" className="job-section-heading">
              {t("jobRequirements")}
            </h2>

            {/* Preferences note */}
            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
                padding: "12px 16px",
                background: "var(--brand-soft)",
                borderRadius: 10,
                borderInlineStart: "4px solid var(--primary)",
              }}
            >
              <Info size={18} style={{ color: "var(--primary)", flexShrink: 0, marginTop: 2 }} />
              <p style={{ fontSize: 13, color: "var(--text)", margin: 0, lineHeight: 1.5 }}>
                {t("preferencesDisclaimer")}
              </p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginTop: 12 }}>
              <div>
                <strong style={{ fontSize: 13, color: "var(--muted)", display: "block" }}>
                  {t("experienceLabel")}
                </strong>
                <span style={{ fontSize: 14, fontWeight: 500 }}>
                  {locale === "ar" ? resolvedJob.experienceAr : resolvedJob.experienceEn}
                </span>
              </div>

              <div>
                <strong style={{ fontSize: 13, color: "var(--muted)", display: "block" }}>
                  {t("preferredLanguageLabel")}
                </strong>
                <span style={{ fontSize: 14, fontWeight: 500 }}>
                  {locale === "ar"
                    ? resolvedJob.preferredLanguageAr
                    : resolvedJob.preferredLanguageEn}
                </span>
              </div>

              <div>
                <strong style={{ fontSize: 13, color: "var(--muted)", display: "block" }}>
                  {t("preferredNationalityLabel")}
                </strong>
                <span style={{ fontSize: 14, fontWeight: 500 }}>
                  {locale === "ar"
                    ? resolvedJob.preferredNationalityAr
                    : resolvedJob.preferredNationalityEn}
                </span>
              </div>

              {resolvedJob.certificationsEn.length > 0 && (
                <div>
                  <strong style={{ fontSize: 13, color: "var(--muted)", display: "block" }}>
                    {t("certificationsLabel")}
                  </strong>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>
                    {(locale === "ar"
                      ? resolvedJob.certificationsAr
                      : resolvedJob.certificationsEn
                    ).join(", ")}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Location Card */}
          <section className="job-section-card" aria-labelledby="section-location">
            <h2 id="section-location" className="job-section-heading">
              {t("jobLocation")}
            </h2>
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 15, fontWeight: 500 }}>
              <MapPin size={20} style={{ color: "var(--primary)" }} />
              <span>
                {cityName}, {regionName}, {countryName}
              </span>
            </div>

            {/* Exact Venue (Hidden before selection per client decision) */}
            {CLIENT_CONFIG.HIDE_EXACT_VENUE_BEFORE_SELECTION ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "12px 16px",
                  borderRadius: 10,
                  background: "var(--background)",
                  border: "1px dashed var(--border)",
                  fontSize: 13,
                  color: "var(--secondary)",
                }}
              >
                <Lock size={15} style={{ color: "var(--muted)" }} />
                <span>{t("exactVenueNotice")}</span>
              </div>
            ) : (
              <p style={{ fontSize: 14, color: "var(--secondary)" }}>
                {locale === "ar" ? resolvedJob.exactVenueAr : resolvedJob.exactVenueEn}
              </p>
            )}
          </section>
        </div>

        {/* Right Column: Sticky Side Card (Desktop) */}
        <aside className="job-sticky-sidebar">
          <div className="job-side-card">
            {/* Status & Deadline */}
            <div>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: isClosed ? "var(--error-bg)" : "var(--success-bg)",
                  color: isClosed ? "var(--error)" : "var(--success)",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <CheckCircle2 size={13} />
                <span>
                  {isClosed
                    ? t("jobClosedTitle")
                    : resolvedJob.tag === "closing_soon"
                      ? t("closesToday")
                      : `${t("closesInDays")} 5 days`}
                </span>
              </span>
            </div>

            {/* Pay Amount */}
            {CLIENT_CONFIG.SHOW_PAY_LOGGED_OUT && (
              <div>
                {resolvedJob.payBasis !== "undisclosed" && typeof resolvedJob.payAmount === "number" ? (
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                    <span style={{ fontSize: 26, fontWeight: 500, color: "var(--text)" }}>
                      {resolvedJob.payAmount} {locale === "ar" ? "ر.س" : "SAR"}
                    </span>
                    <span style={{ fontSize: 15, color: "var(--muted)" }}>
                      {resolvedJob.payBasis === "day"
                        ? t("perDay")
                        : resolvedJob.payBasis === "hour"
                          ? t("perHour")
                          : t("perProject")}
                    </span>
                  </div>
                ) : (
                  <div style={{ fontSize: 16, fontWeight: 600, color: "var(--muted)" }}>
                    {t("payUndisclosed")}
                  </div>
                )}
              </div>
            )}

            {/* Apply & Save Buttons */}
            <div style={{ display: "flex", gap: 10 }}>
              <Button
                variant="primary"
                disabled={isClosed}
                style={{ flex: 1, height: 44, fontSize: 15 }}
                onClick={() => handleApply()}
              >
                {t("applyNow")}
              </Button>
              <button
                type="button"
                className={`job-save-btn ${isSaved ? "saved" : ""}`}
                style={{ width: 44, height: 44 }}
                onClick={() => handleSave()}
                aria-label={t(isSaved ? "saved" : "saveJob")}
              >
                <Heart
                  size={19}
                  fill={isSaved ? "currentColor" : "none"}
                  stroke="currentColor"
                />
              </button>
            </div>

            {/* Metadata Rows */}
            <div className="job-side-meta-rows">
              <div className="job-side-meta-row">
                <span className="job-side-meta-label">
                  <Users size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 6 }} />
                  {t("positionsCount")}
                </span>
                <span className="job-side-meta-val">
                  {resolvedJob.positions}
                </span>
              </div>

              <div className="job-side-meta-row">
                <span className="job-side-meta-label">
                  <Calendar size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 6 }} />
                  {t("durationLabel")}
                </span>
                <span className="job-side-meta-val">
                  {locale === "ar" ? resolvedJob.durationAr : resolvedJob.durationEn}
                </span>
              </div>

              <div className="job-side-meta-row">
                <span className="job-side-meta-label">
                  <Clock size={14} style={{ display: "inline", verticalAlign: "middle", marginInlineEnd: 6 }} />
                  {t("hoursLabel")}
                </span>
                <span className="job-side-meta-val">
                  {locale === "ar" ? resolvedJob.hoursAr : resolvedJob.hoursEn}
                </span>
              </div>

              <div className="job-side-meta-row">
                <span className="job-side-meta-label">{t("payBasisLabel")}</span>
                <span className="job-side-meta-val" style={{ textTransform: "capitalize" }}>
                  {resolvedJob.payBasis}
                </span>
              </div>

              <div className="job-side-meta-row">
                <span className="job-side-meta-label">{t("startDateLabel")}</span>
                <span className="job-side-meta-val">
                  {new Date(resolvedJob.startDate).toLocaleDateString(locale)}
                </span>
              </div>

              <div className="job-side-meta-row">
                <span className="job-side-meta-label">{t("endDateLabel")}</span>
                <span className="job-side-meta-val">
                  {new Date(resolvedJob.endDate).toLocaleDateString(locale)}
                </span>
              </div>
            </div>

            {/* Trust Note */}
            <p className="job-side-trust-note">
              {t(guestPreview ? "guestPreviewBody" : "sideCardNote")}
            </p>
          </div>
        </aside>
      </div>

      {/* More Roles at this Event Section (3 Cards Per Row) */}
      {moreRolesAtEvent.length > 0 && (
        <section className="job-more-roles-section" aria-labelledby="section-more-roles">
          <div className="job-more-roles-header">
            <div className="job-more-roles-heading-wrap">
              <Sparkles size={20} className="job-more-roles-icon directional" />
              <h2 id="section-more-roles" className="job-more-roles-heading">
                {t("moreRolesAtEvent")}
              </h2>
            </div>
            <span className="job-more-roles-count">
              {moreRolesAtEvent.length}{" "}
              {moreRolesAtEvent.length === 1
                ? t("jobCountSummarySingle")
                : t("jobsCountSummary")}
            </span>
          </div>

          <div className="jobs-grid">
            {visibleMoreRoles.map((other) => (
              <JobCard
                key={other.id}
                job={other}
                isSaved={savedJobIds.has(other.id)}
                onSave={handleCardSave}
                onApply={handleCardApply}
              />
            ))}
          </div>

          {moreRolesAtEvent.length > 6 && (
            <div className="job-more-roles-expand-wrap">
              <Button
                variant="secondary"
                onClick={() => setExpandedRoles((prev) => !prev)}
                className="job-more-roles-expand-btn"
              >
                {expandedRoles
                  ? (locale === "ar" ? "عرض أقل" : "Show less")
                  : (locale === "ar"
                      ? `عرض المزيد (${moreRolesAtEvent.length - 6} وظائف إضافية)`
                      : `See more (${moreRolesAtEvent.length - 6} more roles)`)}
                {expandedRoles ? (
                  <ChevronUp size={16} style={{ marginInlineStart: 6 }} />
                ) : (
                  <ChevronDown size={16} style={{ marginInlineStart: 6 }} />
                )}
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Mobile Sticky Bottom Bar (<768px) */}
      <div className="mobile-apply-bar">
        <div>
          {typeof resolvedJob.payAmount === "number" ? (
            <div>
              <span style={{ fontSize: 18, fontWeight: 500 }}>
                {resolvedJob.payAmount} {locale === "ar" ? "ر.س" : "SAR"}
              </span>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {" "}
                {t("perDay")}
              </span>
            </div>
          ) : (
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {t("payUndisclosed")}
            </span>
          )}
          <div style={{ fontSize: 11, color: "var(--muted)" }}>
            {resolvedJob.positions} {t("positionsCount")}
          </div>
        </div>

        <Button
          variant="primary"
          disabled={isClosed}
          style={{ minWidth: 140 }}
          onClick={() => handleApply()}
        >
          {t("applyNow")}
        </Button>
      </div>

      {/* Apply Gate Dialog */}
      <ApplyGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        job={activeJobForGate || resolvedJob}
        variant={gateVariant}
      />
    </div>
  );
}

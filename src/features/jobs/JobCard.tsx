import { useRef, useState, useEffect, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { Heart, MapPin } from "lucide-react";
import type { Job } from "../../types/jobs";
import { usePreferences } from "../../stores/preferences";
import { formatRelativeTime } from "../../utils/relative-time";
import { getCategoryTintStyle } from "../../utils/category-tint";
import { getCategoryByCode, categoryName } from "./jobCategories";
import { CLIENT_CONFIG } from "./clientConfig";

export interface JobCardProps {
  job: Job;
  onApply: (job: Job) => void;
  onSave: (job: Job) => void;
  isSaved?: boolean;
  activeCategoryCode?: string | null;
  index?: number;
}

export function JobCard({
  job,
  onApply,
  onSave,
  isSaved = false,
  activeCategoryCode,
  index = 0,
}: JobCardProps) {
  const { t, locale } = usePreferences();
  const cardRef = useRef<HTMLElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.05,
        rootMargin: "0px 0px -20px 0px",
      },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Category snapshot & tint CSS custom properties
  const category = getCategoryByCode(job.categoryCode);
  const localizedCategoryName = categoryName(category, locale);
  const tintStyle = getCategoryTintStyle(job.categoryCode) as React.CSSProperties;

  // Active vs other language titles
  const primaryTitle = locale === "ar" ? job.titleAr : job.titleEn;
  const secondaryTitle = locale === "ar" ? job.titleEn : job.titleAr;
  const eventName = locale === "ar" ? job.event.nameAr : job.event.nameEn;
  const cityName = locale === "ar" ? job.cityAr : job.cityEn;
  const durationText = locale === "ar" ? job.durationAr : job.durationEn;
  const hoursText = locale === "ar" ? job.hoursAr : job.hoursEn;
  const positionsText =
    job.positions === 1
      ? t("singlePosition")
      : `${job.positions} ${t("positionsCount")}`;

  const metaParts = [durationText, positionsText, hoursText].filter(Boolean);

  // Tag helper matching the reference styling (e.g. warm amber pill for Urgent)
  const renderTag = () => {
    if (!job.tag) return null;
    switch (job.tag) {
      case "urgent":
        return <span className="job-tag-urgent">{t("tagUrgent")}</span>;
      case "new":
        return <span className="job-tag-pill job-tag-new">{t("tagNew")}</span>;
      case "closing_soon":
        return <span className="job-tag-pill job-tag-closing">{t("tagClosingSoon")}</span>;
      case "licence_needed":
        return <span className="job-tag-pill job-tag-licence">{t("tagLicenceNeeded")}</span>;
      default:
        return null;
    }
  };

  const handleSaveClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onSave(job);
  };

  const handleApplyClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onApply(job);
  };

  const detailUrl = `/preview/job/${job.id}${
    activeCategoryCode ? `?category=${encodeURIComponent(activeCategoryCode)}` : ""
  }`;

  return (
    <article
      ref={cardRef}
      className={`job-card ${isVisible ? "job-card-animated" : "job-card-pending"}`}
      style={
        {
          ...tintStyle,
          "--card-stagger": index % 6,
        } as React.CSSProperties
      }
    >
      <div className="job-card-top">
        {/* Meta Line: Category (dot + name), Tag, Posted Time */}
        <div className="job-card-meta-line">
          <div className="job-card-meta-start">
            <span className="job-category-dot" aria-hidden="true" />
            <span className="job-category-name">{localizedCategoryName}</span>
            {renderTag()}
          </div>
          <span className="job-posted-time">
            {formatRelativeTime(job.postedAt, locale)}
          </span>
        </div>

        {/* Title Block & Top-Right Save Heart */}
        <div className="job-card-header-row">
          <div className="job-card-titles">
            <Link
              to={detailUrl}
              state={{ fromCategory: activeCategoryCode }}
              className="job-card-title-primary"
              lang={locale === "ar" ? "ar" : "en"}
            >
              {primaryTitle}
            </Link>
            <span
              className="job-card-title-secondary"
              lang={locale === "ar" ? "en" : "ar"}
            >
              {secondaryTitle}
            </span>
          </div>

          <button
            type="button"
            className={`job-save-btn ${isSaved ? "saved" : ""}`}
            onClick={handleSaveClick}
            aria-label={t(isSaved ? "saved" : "saveJob")}
            title={t(isSaved ? "saved" : "saveJob")}
          >
            <Heart
              size={17}
              fill={isSaved ? "currentColor" : "none"}
              stroke="currentColor"
            />
          </button>
        </div>

        {/* Event and City info with subtle divider underneath */}
        <div className="job-card-event-line">
          <MapPin size={15} className="job-event-pin-icon" aria-hidden="true" />
          <span className="job-event-city-text">
            {eventName} · {cityName}
          </span>
        </div>

        {/* Inline metadata: duration · positions · hours */}
        <div className="job-card-meta-inline">
          {metaParts.map((part, index) => (
            <span key={index}>
              {index > 0 && <span className="job-meta-sep"> · </span>}
              <span>{part}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Footer: Large Pay Figure on inline-start, Apply pill on inline-end */}
      <div className="job-card-footer">
        {CLIENT_CONFIG.SHOW_PAY_LOGGED_OUT ? (
          <div className="job-card-pay">
            {job.payBasis !== "undisclosed" && typeof job.payAmount === "number" ? (
              <>
                <span className="job-pay-amount">
                  {job.payAmount} {locale === "ar" ? "ر.س" : "SAR"}
                </span>
                <span className="job-pay-period">
                  {job.payBasis === "day"
                    ? t("perDay")
                    : job.payBasis === "hour"
                      ? t("perHour")
                      : t("perProject")}
                </span>
              </>
            ) : (
              <span className="job-pay-period" style={{ fontWeight: 600 }}>
                {t("payUndisclosed")}
              </span>
            )}
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          className="job-apply-pill-btn"
          onClick={handleApplyClick}
        >
          {t("apply")}
        </button>
      </div>
    </article>
  );
}

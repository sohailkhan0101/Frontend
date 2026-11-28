import { useState, useMemo, useRef, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search,
  ArrowDown,
  MapPin,
  AlertCircle,
  RefreshCw,
  LayoutGrid,
  ChevronDown,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { Job } from "../../types/jobs";
import { usePreferences } from "../../stores/preferences";
import {
  Button,
  Select,
  EmptyState,
  Skeleton,
  Alert,
} from "../../components/ui/primitives";
import { guestPreview } from "../../app/guestPreview";
import { JobCard } from "./JobCard";
import { ApplyGateDialog } from "./ApplyGateDialog";
import { AllCategoriesDialog } from "./AllCategoriesDialog";
import { LanguageSelectionDialog } from "../auth/LanguageSelectionDialog";
import { CLIENT_CONFIG } from "./clientConfig";
import { SAMPLE_JOBS } from "../../development/fixtures/jobs";
import {
  activeCategories,
  getCategoryByCode,
  categoryName,
  countOpenJobsPerCategory,
  parseCategoryParam,
} from "./jobCategories";
import { getCategoryTintStyle } from "../../utils/category-tint";

export interface JobsPageProps {
  /** Optional custom jobs dataset (defaults to sample fixtures in Stage 1) */
  jobs?: Job[];
  /** Optional visual state override (e.g. for preview testing) */
  visualState?: "default" | "loading" | "empty" | "error";
  /** Optional onRetry handler for error state */
  onRetry?: () => void;
  /** Force open language selection pop-up modal */
  initialLanguageModalOpen?: boolean;
}

export function JobsPage({
  jobs = SAMPLE_JOBS,
  visualState = "default",
  onRetry,
  initialLanguageModalOpen = false,
}: JobsPageProps) {
  const { t, locale, setLocale } = usePreferences();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInput = useRef<HTMLInputElement>(null);
  const onboardingPath = guestPreview ? "/preview/personal" : "/register";
  const onboardingLabel = t(guestPreview ? "exploreOnboarding" : "createAccount");

  // Language Selection Pop-up Modal State
  const [languageModalOpen, setLanguageModalOpen] = useState<boolean>(() => {
    if (initialLanguageModalOpen) return true;
    const q = searchParams.get("langSelect");
    const q2 = searchParams.get("selectLanguage");
    if (q === "1" || q === "true" || q2 === "1" || q2 === "true") return true;
    if (typeof window !== "undefined" && window.location.pathname === "/language") return true;
    return false;
  });

  useEffect(() => {
    const q = searchParams.get("langSelect");
    const q2 = searchParams.get("selectLanguage");
    if (
      initialLanguageModalOpen ||
      q === "1" ||
      q === "true" ||
      q2 === "1" ||
      q2 === "true" ||
      (typeof window !== "undefined" && window.location.pathname === "/language")
    ) {
      setLanguageModalOpen(true);
    }
  }, [initialLanguageModalOpen, searchParams]);

  const handleLanguageContinue = (chosenLocale: "en" | "ar") => {
    setLocale(chosenLocale);
    setLanguageModalOpen(false);
    if (searchParams.has("langSelect") || searchParams.has("selectLanguage")) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("langSelect");
        next.delete("selectLanguage");
        return next;
      });
    }
    if (typeof window !== "undefined" && window.location.pathname === "/language") {
      navigate("/jobs", { replace: true });
    }
  };

  const handleLanguageClose = () => {
    setLanguageModalOpen(false);
    if (searchParams.has("langSelect") || searchParams.has("selectLanguage")) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("langSelect");
        next.delete("selectLanguage");
        return next;
      });
    }
    if (typeof window !== "undefined" && window.location.pathname === "/language") {
      navigate("/jobs", { replace: true });
    }
  };

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState("all");
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState(15);

  // URL state synchronization for category (?category=<code>)
  const rawCategoryParam = searchParams.get("category");
  const activeCategoryCode = parseCategoryParam(rawCategoryParam);
  const [activeNavCategory, setActiveNavCategory] = useState<string>(
    activeCategoryCode ?? "all",
  );

  useEffect(() => {
    if (activeCategoryCode) {
      setActiveNavCategory(activeCategoryCode);
    } else {
      setActiveNavCategory("all");
    }
  }, [activeCategoryCode]);

  // Dialog states
  const [gateOpen, setGateOpen] = useState(false);
  const [activeJobForGate, setActiveJobForGate] = useState<Job | null>(null);
  const [gateVariant, setGateVariant] = useState<"apply" | "save">("apply");
  const [categoriesDialogOpen, setCategoriesDialogOpen] = useState(false);

  // References for keyboard accessibility & focus management
  const allCategoriesBtnRef = useRef<HTMLButtonElement>(null);

  // Count open jobs per category
  const openCategoryCounts = useMemo(
    () => countOpenJobsPerCategory(jobs),
    [jobs],
  );

  const totalOpenJobs = useMemo(
    () => jobs.filter((j) => j.status === "open").length,
    [jobs],
  );

  // Categories in sidebar: matched to taxonomy order so sidebar navigation reflects the page sequence
  const chipCategories = useMemo(() => {
    const active = activeCategories();
    return active
      .filter((cat) => (openCategoryCounts[cat.code] || 0) > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [openCategoryCounts]);

  // Distinct cities list for filter
  const cities = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => set.add(j.cityEn));
    return Array.from(set);
  }, [jobs]);

  // Category selection handler: updates category filter, resets pagination to 15, and syncs URL
  const handleSelectCategory = (code: string) => {
    setActiveNavCategory(code);
    setVisibleCount(15);
    if (code === "all") {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("category");
        return next;
      });
    } else {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("category", code);
        return next;
      });
    }
  };

  // Combining filters: Category + Search + City, sorted chronologically by post time (newest first)
  const filteredJobs = useMemo(() => {
    let result = jobs.filter((j) => j.status === "open");

    // Category filter
    if (activeNavCategory !== "all") {
      result = result.filter(
        (j) => j.categoryCode.toLowerCase() === activeNavCategory.toLowerCase(),
      );
    }

    // City filter
    if (selectedCity !== "all") {
      result = result.filter((j) => j.cityEn === selectedCity);
    }

    // Text search query
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter((j) => {
        const cat = getCategoryByCode(j.categoryCode);
        return (
          j.titleEn.toLowerCase().includes(q) ||
          j.titleAr.includes(q) ||
          j.roleEn.toLowerCase().includes(q) ||
          j.roleAr.includes(q) ||
          j.event.nameEn.toLowerCase().includes(q) ||
          j.event.nameAr.includes(q) ||
          (cat &&
            (cat.nameEn.toLowerCase().includes(q) ||
              cat.nameAr.includes(q)))
        );
      });
    }

    // Sort chronologically by post time (newest first)
    result.sort(
      (a, b) => new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime(),
    );

    // Apply visibility limit if client decision restricts to N jobs
    if (CLIENT_CONFIG.JOB_VISIBILITY_LIMIT) {
      result = result.slice(0, CLIENT_CONFIG.JOB_VISIBILITY_LIMIT);
    }

    return result;
  }, [jobs, activeNavCategory, searchQuery, selectedCity]);

  // Reset pagination when search, city, or category filter changes
  useEffect(() => {
    setVisibleCount(15);
  }, [searchQuery, selectedCity, activeNavCategory]);

  // Visible jobs slice (15 initially, more on "See more")
  const visibleJobs = useMemo(
    () => filteredJobs.slice(0, visibleCount),
    [filteredJobs, visibleCount],
  );

  const activeCategoryObj = useMemo(() => {
    if (activeNavCategory === "all") return null;
    return getCategoryByCode(activeNavCategory);
  }, [activeNavCategory]);

  const listTitle = useMemo(() => {
    if (activeCategoryObj) {
      return categoryName(activeCategoryObj, locale);
    }
    return t("latestJobs");
  }, [activeCategoryObj, locale, t]);

  const handleApply = (job: Job) => {
    setActiveJobForGate(job);
    setGateVariant("apply");
    setGateOpen(true);
  };

  const handleSave = (job: Job) => {
    setSavedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(job.id)) {
        next.delete(job.id);
      } else {
        next.add(job.id);
        if (!guestPreview) {
          setActiveJobForGate(job);
          setGateVariant("save");
          setGateOpen(true);
        }
      }
      return next;
    });
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCity("all");
    setActiveNavCategory("all");
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("category");
      return next;
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const emptyStateTitle = t("noJobsMatchTitle");

  return (
    <>
      <div className={`jobs-page ${languageModalOpen ? "jobs-page-blurred" : ""}`}>
      <section className="jobs-hero-banner" aria-labelledby="jobs-hero-title">
        <div className="jobs-hero-content">
          <div className="jobs-hero-titles">
            <h1 id="jobs-hero-title">{t("jobsBannerTitleEn")}</h1>
          </div>
          <p className="jobs-hero-subtitle">{t("jobsBannerSubtitle")}</p>
          <div className="jobs-hero-actions">
            <Button onClick={() => searchInput.current?.focus()}>
              {t("jobsList")}
              <ArrowDown size={17} aria-hidden="true" />
            </Button>
            <span className="jobs-hero-location">
              <MapPin size={15} aria-hidden="true" />
              {t("topCitiesStat")}
            </span>
          </div>
        </div>
        <div className="jobs-hero-brand-art" aria-hidden="true">
          <img className="jobs-hero-ribbons" src="/brand/ribbon-flow-pair.webp" alt="" />
          <img className="jobs-hero-brand-mark" src="/brand/logo-mark.png" alt="" />
        </div>
      </section>

      {/* Main Jobs Content Area: Top Search Bar, Sidebar on Left, Content on Right */}
      <div className="jobs-content-wrap">
        {/* Top Search & City Filter Bar (Sticky with scroll) */}
        <div className="jobs-top-search-sticky-container">
          <div className="jobs-top-search-bar" role="search" aria-label={t("searchPlaceholder")}>
            <div className="jobs-top-search-input-wrap">
              <Search size={18} className="jobs-search-icon" />
              <input
                id="jobs-search-top"
                ref={searchInput}
                type="search"
                className="jobs-top-search-input"
                placeholder={t("searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={t("searchPlaceholder")}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="jobs-search-clear-icon-btn"
                  onClick={() => setSearchQuery("")}
                  aria-label={t("clearFilters")}
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <div className="jobs-top-city-wrap">
              <Select
                id="jobs-city-top"
                label={t("filterAllCities")}
                hideLabel
                value={selectedCity}
                onValueChange={(val) => setSelectedCity(val)}
              >
                <option value="all">{t("filterAllCities")}</option>
                {cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        <div className="jobs-layout-container">
          {/* Left Filter Sidebar */}
          <aside className="jobs-sidebar" aria-label={t("filterByCategory")}>
            <div className="jobs-sidebar-header">
              <div className="jobs-sidebar-title-wrap">
                <SlidersHorizontal size={17} className="jobs-sidebar-icon" />
                <h2 className="jobs-sidebar-title">{t("categoriesFilterLabel")}</h2>
                <span className="jobs-sidebar-cat-total">
                  {chipCategories.length + 1}
                </span>
              </div>
              {(searchQuery.trim() !== "" ||
                selectedCity !== "all" ||
                activeNavCategory !== "all") && (
                <button
                  type="button"
                  className="jobs-sidebar-clear-btn"
                  onClick={handleClearFilters}
                >
                  {t("clearFilters")}
                </button>
              )}
            </div>

            {/* Categories Filter List */}
            <div
              className="jobs-sidebar-category-list"
              role="group"
              aria-label={t("filterByCategory")}
            >
              {/* "All jobs" option */}
              <button
                type="button"
                aria-pressed={activeNavCategory === "all"}
                className={`jobs-sidebar-cat-item ${
                  activeNavCategory === "all" ? "active" : ""
                }`}
                onClick={() => handleSelectCategory("all")}
              >
                <span className="jobs-sidebar-cat-name">{t("allJobs")}</span>
                <span className="jobs-sidebar-cat-count">
                  {totalOpenJobs}
                </span>
              </button>

              {/* Categories with open jobs */}
              {chipCategories.map((cat) => {
                const isSelected = activeNavCategory === cat.code;
                const name = categoryName(cat, locale);
                const count = openCategoryCounts[cat.code] || 0;
                const tintStyle = getCategoryTintStyle(
                  cat.code,
                ) as React.CSSProperties;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`jobs-sidebar-cat-item ${
                      isSelected ? "active" : ""
                    }`}
                    style={tintStyle}
                    onClick={() => handleSelectCategory(cat.code)}
                  >
                    <div className="jobs-sidebar-cat-info">
                      <span
                        className="jobs-sidebar-cat-dot"
                        aria-hidden="true"
                      />
                      <span className="jobs-sidebar-cat-name">{name}</span>
                    </div>
                    <span className="jobs-sidebar-cat-count">{count}</span>
                  </button>
                );
              })}
            </div>

            {/* "All categories" modal trigger button */}
            <button
              ref={allCategoriesBtnRef}
              type="button"
              className="jobs-sidebar-all-categories-btn"
              onClick={() => setCategoriesDialogOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={categoriesDialogOpen}
            >
              <LayoutGrid size={14} />
              <span>{t("allCategoriesBtn")}</span>
            </button>
          </aside>

          {/* Right Main Content Area */}
          <main className="jobs-main-content">
            {/* State Handlers: Loading, Error, Empty, or Jobs Categories */}
            {visualState === "loading" ? (
              <div className="jobs-grid">
                <Skeleton />
                <Skeleton />
                <Skeleton />
                <Skeleton />
                <Skeleton />
                <Skeleton />
              </div>
            ) : visualState === "error" ? (
              <Alert tone="error">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                  }}
                >
                  <span>{t("errorBody")}</span>
                  {onRetry && (
                    <Button variant="secondary" onClick={onRetry}>
                      <RefreshCw size={14} style={{ marginInlineEnd: 6 }} />
                      {t("retry")}
                    </Button>
                  )}
                </div>
              </Alert>
            ) : filteredJobs.length === 0 || visualState === "empty" ? (
              <EmptyState
                icon={<AlertCircle size={32} />}
                title={emptyStateTitle}
                body={t("noJobsMatchBody")}
              >
                <div
                  style={{
                    marginTop: 16,
                    display: "flex",
                    gap: 10,
                    justifyContent: "center",
                  }}
                >
                  <Button variant="secondary" onClick={handleClearFilters}>
                    {t("clearFilters")}
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => navigate(onboardingPath)}
                  >
                    {onboardingLabel}
                  </Button>
                </div>
              </EmptyState>
            ) : (
              <section aria-label={listTitle}>
                <div
                  className="jobs-results-header"
                  style={{ marginBottom: 24 }}
                >
                  <h2 className="jobs-results-title">{listTitle}</h2>
                  <span className="jobs-count-badge">
                    {filteredJobs.length}{" "}
                    {filteredJobs.length === 1
                      ? t("jobCountSummarySingle")
                      : t("jobsCountSummary")}
                  </span>
                </div>

                {/* Flat grid of jobs sorted by time of post */}
                <div className="jobs-grid">
                  {visibleJobs.map((job, idx) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      index={idx}
                      onApply={handleApply}
                      onSave={handleSave}
                      isSaved={savedJobIds.has(job.id)}
                      activeCategoryCode={
                        activeNavCategory !== "all" ? activeNavCategory : null
                      }
                    />
                  ))}
                </div>

                {/* Showcase 15 and then see more */}
                {filteredJobs.length > visibleCount && (
                  <div className="jobs-category-see-more-wrap" style={{ marginTop: 32 }}>
                    <button
                      type="button"
                      className="jobs-category-see-more-btn"
                      onClick={() => setVisibleCount((prev) => prev + 15)}
                      aria-label={t("seeMore")}
                    >
                      <span>{t("seeMore")}</span>
                      <ChevronDown size={16} className="see-more-icon" />
                    </button>
                  </div>
                )}

                {/* Optional locked jobs teaser box */}
                {CLIENT_CONFIG.SHOW_LOCKED_JOBS_TEASER && (
                  <div
                    style={{
                      marginTop: 24,
                      padding: "18px 24px",
                      borderRadius: "var(--field-radius)",
                      background: "var(--brand-soft)",
                      border: "1px dashed var(--primary)",
                      textAlign: "center",
                      fontSize: 14,
                      color: "var(--primary)",
                    }}
                  >
                    <strong>+18 {t("lockedJobsTeaser")}</strong>
                    <Button
                      variant="primary"
                      style={{ marginInlineStart: 12 }}
                      onClick={() => navigate(onboardingPath)}
                    >
                      {onboardingLabel}
                    </Button>
                  </div>
                )}
              </section>
            )}
          </main>
        </div>

        {/* Three-step "How it works" */}
        {!guestPreview && (
          <section
            className="how-it-works-section"
            aria-label={t("howItWorksTitle")}
          >
            <h2 style={{ fontSize: 22, fontWeight: 600 }}>
              {t("howItWorksTitle")}
            </h2>
            <div className="how-it-works-grid">
              <div className="how-step-card">
                <h3>{t("howItWorksStep1Title")}</h3>
                <p>{t("howItWorksStep1Body")}</p>
              </div>
              <div className="how-step-card">
                <h3>{t("howItWorksStep2Title")}</h3>
                <p>{t("howItWorksStep2Body")}</p>
              </div>
              <div className="how-step-card">
                <h3>{t("howItWorksStep3Title")}</h3>
                <p>{t("howItWorksStep3Body")}</p>
              </div>
            </div>
          </section>
        )}

        {/* Closing Call-to-action Band */}
        <section className="jobs-cta-band" aria-labelledby="jobs-cta-title">
          <h2 id="jobs-cta-title">{t(guestPreview ? "guestPreviewTitle" : "ctaTitle")}</h2>
          <p>{t(guestPreview ? "guestPreviewBody" : "ctaBody")}</p>
          <Button
            variant="primary"
            style={{ minWidth: 180, height: 46, fontSize: 15 }}
            onClick={() => navigate(onboardingPath)}
          >
            {onboardingLabel}
          </Button>
        </section>
      </div>

      {/* Apply Gate Dialog */}
      <ApplyGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        job={activeJobForGate}
        variant={gateVariant}
      />

      {/* All Categories Grid Dialog / Bottom Sheet */}
      <AllCategoriesDialog
        open={categoriesDialogOpen}
        onClose={() => setCategoriesDialogOpen(false)}
        selectedCategory={activeNavCategory}
        onSelectCategory={handleSelectCategory}
        jobs={jobs}
        triggerRef={allCategoriesBtnRef}
      />
    </div>

    {/* Language Selection Pop-up Screen with blurred Job Opening Page behind it */}
    <LanguageSelectionDialog
      isOpen={languageModalOpen}
      onClose={handleLanguageClose}
      onContinue={handleLanguageContinue}
    />
  </>
);
}

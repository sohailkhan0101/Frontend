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
  EmptyState,
  Skeleton,
  Alert,
} from "../../components/ui/primitives";
import { useSession } from "../../stores/session";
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
  matchesCategorySearch,
  normalizeArabic,
} from "./jobCategories";
import { getCategoryTintStyle } from "../../utils/category-tint";

const jobTabs = [
  { id: "latest", label: "latestTab" },
  { id: "urgent", label: "tagUrgent" },
  { id: "closing_soon", label: "tagClosingSoon" },
] as const;
type JobTab = (typeof jobTabs)[number]["id"];

const jobFilters = [
  { field: "cityEn", localized: "cityAr", label: "jobLocations", searchLabel: "searchJobLocations" },
  { field: "industryEn", localized: "industryAr", label: "jobIndustries", searchLabel: "searchJobIndustries" },
  { field: "roleEn", localized: "roleAr", label: "jobRoles", searchLabel: "searchJobRoles" },
] as const;

type FilterField = (typeof jobFilters)[number]["field"];
const emptySelections: Record<FilterField, string[]> = { cityEn: [], industryEn: [], roleEn: [] };

export interface JobsPageProps {
  /** Optional custom jobs dataset (defaults to sample fixtures in Stage 1) */
  jobs?: Job[];
  signedInPreview?: boolean;
  /** Optional visual state override (e.g. for preview testing) */
  visualState?: "default" | "loading" | "empty" | "error";
  /** Optional onRetry handler for error state */
  onRetry?: () => void;
  /** Force open language selection pop-up modal */
  initialLanguageModalOpen?: boolean;
}

export function JobsPage({
  jobs = SAMPLE_JOBS,
  signedInPreview,
  visualState = "default",
  onRetry,
  initialLanguageModalOpen = false,
}: JobsPageProps) {
  const { t, locale, setLocale } = usePreferences();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const listingsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const listings = listingsRef.current;
    if (!listings) return;
    const search = listings.querySelector<HTMLElement>(".jobs-top-search-sticky-container");
    const filters = listings.querySelector<HTMLElement>(".jobs-sidebar");
    if (!search || !filters) return;
    const update = () => {
      listings.style.setProperty("--jobs-search-height", `${search.offsetHeight}px`);
      listings.style.setProperty("--jobs-filter-height", `${filters.offsetHeight}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(search);
    observer.observe(filters);
    return () => observer.disconnect();
  }, []);

  const searchInput = useRef<HTMLInputElement>(null);
  const session = useSession();
  const signedIn = signedInPreview ?? (session.kind === "access");
  const onboardingPath = signedInPreview ? "/preview/profile" : signedIn ? "/profile" : "/register";
  const onboardingLabel = t(signedIn ? "myProfile" : "signUpAction");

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
  const [activeTab, setActiveTab] = useState<JobTab>("latest");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterQueries, setFilterQueries] = useState({ category: "", cityEn: "", industryEn: "", roleEn: "" });

  function filterSearch(field: FilterField | "category", label: string) {
    return (
      <input
        className="jobs-filter-search"
        type="search"
        aria-label={label}
        placeholder={label}
        value={filterQueries[field]}
        onChange={event => {
          const value = event.currentTarget.value;
          setFilterQueries(previous => ({ ...previous, [field]: value }));
        }}
      />
    );
  }

  const [selections, setSelections] = useState(emptySelections);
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

  const visibleCategories = chipCategories.filter(cat => matchesCategorySearch(cat, filterQueries.category));

  const filterGroups = useMemo(() => jobFilters.map((filter) => {
    const choices = new Map<string, string>();
    for (const job of jobs) {
      const value = job[filter.field];
      if (job.status === "open" && value) {
        choices.set(value, job[filter.localized] || value);
      }
    }
    const query = normalizeArabic(filterQueries[filter.field]);
    const options = Array.from(choices)
      .filter(([en, ar]) => normalizeArabic(en).includes(query) || normalizeArabic(ar).includes(query))
      .map(([en, ar]) => [en, locale === "ar" ? ar : en] as const)
      .sort((a, b) => a[1].localeCompare(b[1], locale));
    return { ...filter, choices: options, arabicNames: choices };
  }), [jobs, locale, filterQueries]);

  function toggleFilter(field: FilterField, value: string) {
    setSelections(previous => {
      const values = previous[field];
      return { ...previous, [field]: values.includes(value)
        ? values.filter(item => item !== value)
        : [...values, value] };
    });
  }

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

    result = result.filter(job => jobFilters.every(({ field }) =>
      !selections[field].length || selections[field].includes(job[field])
    ));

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

    return activeTab === "latest" ? result : result.filter(job => job.tag === activeTab);
  }, [jobs, activeNavCategory, searchQuery, selections, activeTab]);

  // Reset pagination when search, city, or category filter changes
  useEffect(() => {
    setVisibleCount(15);
  }, [searchQuery, selections, activeNavCategory, activeTab]);

  // Visible jobs slice (15 initially, more on "See more")
  const visibleJobs = useMemo(
    () => filteredJobs.slice(0, visibleCount),
    [filteredJobs, visibleCount],
  );

  const activeCategoryObj = useMemo(() => {
    if (activeNavCategory === "all") return null;
    return getCategoryByCode(activeNavCategory);
  }, [activeNavCategory]);

  const selectedBadges = filterGroups.flatMap(({ field, label, arabicNames }) =>
    selections[field].map(value => ({
      key: `${field}-${value}`,
      group: t(label),
      name: locale === "ar" ? arabicNames.get(value) || value : value,
      remove: () => toggleFilter(field, value),
    }))
  );
  if (activeCategoryObj) {
    selectedBadges.unshift({
      key: "category",
      group: t("categoriesFilterLabel"),
      name: categoryName(activeCategoryObj, locale),
      remove: () => handleSelectCategory("all"),
    });
  }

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
        if (!signedIn) {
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
    setSelections(emptySelections);
    setFilterQueries({ category: "", cityEn: "", industryEn: "", roleEn: "" });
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
          <img className="jobs-hero-brand-mark" src="/brand/logo-mark.png" alt="" />
        </div>
      </section>

      {/* Main Jobs Content Area: Top Search Bar, Sidebar on Left, Content on Right */}
      <div ref={listingsRef} className="jobs-content-wrap jobs-listings">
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
          </div>
        </div>

        <div className="jobs-layout-container">
          {/* Left Filter Sidebar */}
          <aside className="jobs-sidebar" aria-label={t("filtersHeading")}>
            <div className="jobs-sidebar-header">
              <div className="jobs-sidebar-title-wrap">
                <SlidersHorizontal size={17} className="jobs-sidebar-icon" />
                <h2 className="jobs-sidebar-title">{t("filtersHeading")}</h2>

              </div>
              {(searchQuery.trim() !== "" ||
                jobFilters.some(({ field }) => selections[field].length > 0) ||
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

            {selectedBadges.length > 0 && (
              <div className="jobs-selected-filters" role="group" aria-label={t("selectedJobFilters")}>
                {selectedBadges.map(badge => (
                  <button
                    key={badge.key}
                    type="button"
                    onClick={badge.remove}
                    aria-label={`${t("remove")} · ${badge.group} · ${badge.name}`}
                  >
                    <span>{badge.name}</span>
                    <X size={14} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            <details className="jobs-filter-group">
              <summary>
                {t("categoriesFilterLabel")}
                {activeCategoryObj && <small>{categoryName(activeCategoryObj, locale)}</small>}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              {filterSearch("category", t("searchCategoriesPlaceholder"))}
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
                {visibleCategories.map((cat) => {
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

              {visibleCategories.length === 0 && <p role="status">{t("noCategoriesFound")}</p>}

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
            </details>
            {filterGroups.map(({ field, label, searchLabel, choices }) => (
              <details key={field} className="jobs-filter-group">
                <summary>
                  {t(label)}
                  {selections[field].length > 0 && <small>{selections[field].length}</small>}
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                {filterSearch(field, t(searchLabel))}
                {choices.length === 0 && <p role="status">{t("noFilterOptions")}</p>}
                <div className="jobs-filter-options">
                  {choices.map(([value, name]) => (
                    <label key={value}>
                      <input type="checkbox" checked={selections[field].includes(value)}
                        onChange={() => toggleFilter(field, value)} />
                      {name}
                    </label>
                  ))}
                </div>
              </details>
            ))}
          </aside>

          {/* Right Main Content Area */}
          <div className="jobs-main-content">
            <div className="jobs-view-tabs" role="tablist" aria-label={t("jobViews")}>
              {jobTabs.map(({ id, label }, index) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`jobs-tab-${id}`}
                  aria-selected={activeTab === id}
                  aria-controls="jobs-results-panel"
                  tabIndex={activeTab === id ? 0 : -1}
                  onClick={() => setActiveTab(id)}
                  onKeyDown={event => {
                    const forward = locale === "ar" ? -1 : 1;
                    let next = index;
                    switch (event.key) {
                      case "ArrowRight": next += forward; break;
                      case "ArrowLeft": next -= forward; break;
                      case "Home": next = 0; break;
                      case "End": next = jobTabs.length - 1; break;
                      default: return;
                    }
                    event.preventDefault();
                    const tab = jobTabs[(next + jobTabs.length) % jobTabs.length];
                    setActiveTab(tab.id);
                    document.getElementById(`jobs-tab-${tab.id}`)?.focus();
                  }}
                >
                  {t(label)}
                  {activeTab === id && visualState !== "loading" && visualState !== "error" && (
                    <> ({(visualState === "empty" ? 0 : filteredJobs.length).toLocaleString(locale)})</>
                  )}
                </button>
              ))}
            </div>
            <div id="jobs-results-panel" role="tabpanel" aria-labelledby={`jobs-tab-${activeTab}`} tabIndex={0}>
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
              <section>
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
            </div>
          </div>
        </div>
      </div>

      <div className="jobs-content-wrap">

        {/* Three-step "How it works" */}
        {!signedIn && (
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
        {!signedIn && <section className="jobs-cta-band" aria-labelledby="jobs-cta-title">
          <h2 id="jobs-cta-title">{t("ctaTitle")}</h2>
          <p>{t("ctaBody")}</p>
          <Button
            variant="primary"
            style={{ minWidth: 180, height: 46, fontSize: 15 }}
            onClick={() => navigate(onboardingPath)}
          >
            {onboardingLabel}
          </Button>
        </section>}
      </div>

      {/* Apply Gate Dialog */}
      <ApplyGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        job={activeJobForGate}
        variant={gateVariant}
        signedInPreview={signedInPreview}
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

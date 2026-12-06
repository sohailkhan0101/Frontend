import { useEffect, useRef, type RefObject } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/primitives";
import { usePreferences } from "../../stores/preferences";

export function useListingsLayout() {
  const listingsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const listings = listingsRef.current;
    if (!listings) return;
    const search = listings.querySelector<HTMLElement>(
      ".jobs-top-search-sticky-container",
    );
    const filters = listings.querySelector<HTMLElement>(".jobs-sidebar");
    if (!search || !filters) return;
    const update = () => {
      listings.style.setProperty(
        "--jobs-search-height",
        `${search.offsetHeight}px`,
      );
      listings.style.setProperty(
        "--jobs-filter-height",
        `${filters.offsetHeight}px`,
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(search);
    observer.observe(filters);
    return () => observer.disconnect();
  }, []);

  return listingsRef;
}
export function JobsHero({
  searchInput,
}: {
  searchInput: RefObject<HTMLInputElement | null>;
}) {
  const location = useLocation();
  const { t } = usePreferences();
  return (
    <section className="jobs-hero-banner" aria-labelledby="jobs-hero-title">
      <div className="jobs-hero-content">
        <h1 id="jobs-hero-title">{t("jobsBannerTitleEn")}</h1>
        <p>{t("jobsBannerSubtitle")}</p>
        <div className="jobs-hero-actions">
          <Button
            variant="secondary"
            onClick={() => searchInput.current?.focus()}
          >
            {t("jobsList")}
          </Button>
          <Link
            className="button button-secondary"
            to="/events"
            state={{ origin: location.pathname + location.search }}
          >
            {t("exploreEvents")}
          </Link>
        </div>
      </div>
    </section>
  );
}
export function JobsFooter({
  signedIn,
  onboardingPath,
  onboardingLabel,
}: {
  signedIn: boolean;
  onboardingPath: string;
  onboardingLabel: string;
}) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  return (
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
      {!signedIn && (
        <section className="jobs-cta-band" aria-labelledby="jobs-cta-title">
          <h2 id="jobs-cta-title">{t("ctaTitle")}</h2>
          <p>{t("ctaBody")}</p>
          <Button
            variant="primary"
            style={{ minWidth: 180, height: 46, fontSize: 15 }}
            onClick={() => navigate(onboardingPath)}
          >
            {onboardingLabel}
          </Button>
        </section>
      )}
    </div>
  );
}

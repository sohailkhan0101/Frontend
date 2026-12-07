import {PrivacyCases,Retention} from "../governance/Privacy";
import {Reports} from "../governance/Reports";
import {AdminPolicies} from "../governance/Policies";
import { Ratings } from "../staffRecords/Ratings";
import { Payments } from "../staffRecords/Payments";
import {Roster} from "../assignments/Roster";
import {StaffHiring} from "../applications/Staff";
import { guestPreview } from "../../app/guestPreview";
import { PageMenu } from "../../development/PageMenu";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronDown, Globe2, LayoutDashboard, LogOut, Menu } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { loginApi } from "../../api/login.api";
import { session } from "../../stores/session";
import { usePreferences } from "../../stores/preferences";
import { adminSections } from "./sections";
import { allowsSection, type AdminIdentity } from "./access";
import { isMetricDirectory, MetricDirectory } from "./MetricDirectory";
import { Overview } from "./Overview";
import { StaffAccess } from "./StaffAccess";
import { Taxonomy, taxonomyUrl } from "./taxonomy/Taxonomy";
import { collections, hierarchy, shared } from "./taxonomy/catalogue";
import { MasterData } from "./master-data/MasterData";
import { Reviews } from "../reviews/Reviews";
import { Publishing } from "./events/Publishing";
import { FormsAdmin, formsView, formViews } from "./forms/FormsAdmin";
import "./admin.css";

const masterDataLinks = [
  ["languages", ["Languages", "اللغات"]],
  ["education-levels", ["Education levels", "المستويات التعليمية"]],
  ["experience-levels", ["Experience levels", "مستويات الخبرة"]],
  ["banks", ["Banks", "البنوك"]],
  ["currencies", ["Currencies", "العملات"]],
  ["identity-document-types", ["Identity document types", "أنواع وثائق الهوية"]],
  ["document-types", ["Upload document types", "أنواع مستندات الرفع"]],
] as const;

export function AdminPanel({viewer,refresh=0}: {viewer:AdminIdentity;refresh?:number}) {
  const { section } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [logoutState, setLogoutState] = useState<"idle" | "pending" | "failed">("idle");
  const { locale, setLocale, t } = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const [search] = useSearchParams();
  const [expanded, setExpanded] = useState<boolean>();
  const inTaxonomy = section === "taxonomy";
  const showTaxonomy = expanded ?? inTaxonomy;
  const [masterExpanded, setMasterExpanded] = useState<boolean>();
  const inMasterData = section === "master-data";
  const showMasterData = masterExpanded ?? inMasterData;
  const [formsExpanded, setFormsExpanded] = useState<boolean>();
  const inForms = section === "forms";
  const showForms = formsExpanded ?? inForms;
  useEffect(() => setFormsExpanded(undefined), [inForms]);
  const activeFormsView = formsView(search.get("view"));
  const inReviews=section==="reviews";
  const requestedScope = search.get("scope");
  const reviewScope = requestedScope === "role" || (!requestedScope && !viewer.permissions.includes("profile.review") && viewer.permissions.includes("role.review")) ? "role" : "profile";
  const [reviewExpanded,setReviewExpanded]=useState<boolean>();
  const showReviews=reviewExpanded??inReviews;
  useEffect(()=>setReviewExpanded(undefined),[inReviews]);
  const inPublishing = section === "events-jobs";
  const publishingView = search.get("view") === "jobs" ? "jobs" : "events";
  const [publishingExpanded, setPublishingExpanded] = useState<boolean>();
  const showPublishing = publishingExpanded ?? inPublishing;
  useEffect(() => setPublishingExpanded(undefined), [inPublishing]);
  const ar = locale === "ar";
  const i = ar ? 1 : 0;
  const current = adminSections.find(item => item.slug === section);
  const visible = adminSections.filter(s => !("hideFromSidebar" in s && s.hideFromSidebar) && allowsSection(viewer, s.slug));
  const directory = section === "staff" || section === "workers";
  const overview = ar ? "نظرة عامة" : "Overview";
  if (section && !current) return <Navigate replace to="/admin" />;

  const forbidden = !!section && (!allowsSection(viewer,section) || (inReviews && !viewer.permissions.includes(reviewScope+".review")));


  async function signOut() {
    if (guestPreview) { navigate("/"); return; }
    setLogoutState("pending");
    try {
      await loginApi.logout();
    } catch {
      setLogoutState("failed");
      return;
    }
    session.clear();
    queryClient.clear();
    navigate("/login", { replace: true });
  }

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <Link to="/admin" className="admin-brand" onClick={() => setMenuOpen(false)}>
          <img src="/brand/logo-mark.png" alt="" />
          <strong>{ar ? "مطلوب" : "Matloob"}</strong>
          <span>{ar ? "الإدارة" : "Administration"}</span>
        </Link>
        {(guestPreview || import.meta.env.DEV) && <PageMenu />}
        <button type="button" className="admin-language" onClick={() => setLocale(ar ? "en" : "ar")}>
          <Globe2 size={16} />{ar ? "English" : "العربية"}
        </button>
        <button type="button" className="admin-language" disabled={logoutState === "pending"} onClick={signOut}>
          <LogOut size={16} aria-hidden="true" />{t("signOut")}
        </button>
        {logoutState === "failed" && <span className="admin-logout-error" role="alert">{t("logoutFailure")}</span>}
      </header>
      <aside className="admin-side">
        <button type="button" className="admin-menu" aria-controls="admin-nav" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}><Menu size={18} />{ar ? "القائمة" : "Menu"}</button>
        <nav id="admin-nav" aria-label={ar ? "أقسام الإدارة" : "Admin sections"} data-open={menuOpen}>
          <NavLink to="/admin" end onClick={() => setMenuOpen(false)}><LayoutDashboard />{overview}</NavLink>
          {visible.map(({ slug, name, icon: Icon }) => slug === "taxonomy" ? (
            <div key={slug} className="tax-nav">
              <button className="tax-nav-toggle" data-active={inTaxonomy} aria-expanded={showTaxonomy} onClick={() => setExpanded(!showTaxonomy)}><Icon size={18}/>{name[i]}<ChevronDown size={15}/></button>
              {showTaxonomy && <div className="tax-nav-links">{[hierarchy,shared].map((group,index) => <div key={index}>
                <strong>{index ? (ar ? "المصطلحات المشتركة" : "Shared terms") : (ar ? "التسلسل المهني" : "Occupational hierarchy")}</strong>
                {group.map(k => <Link key={k} to={taxonomyUrl(k)} aria-current={inTaxonomy && (search.get("origin") || search.get("view") || "roles") === k ? "page" : undefined} onClick={() => setMenuOpen(false)}>{collections[k][i]}</Link>)}</div>)}</div>}
            </div>
          ) : slug === "reviews" ? (
            <div key={slug} className="tax-nav">
              <button className="tax-nav-toggle" data-active={inReviews} aria-expanded={showReviews} onClick={()=>setReviewExpanded(!showReviews)}><Icon size={18}/>{name[i]}<ChevronDown size={15}/></button>
              {showReviews && <div className="tax-nav-links"><div>{(["profile","role"] as const).filter(scope=>viewer.permissions.includes(scope+".review")).map(scope=>
                <Link key={scope} to={"/admin/reviews?scope="+scope} aria-current={inReviews&&reviewScope===scope?"page":undefined} onClick={()=>setMenuOpen(false)}>
                  {scope==="profile"?(ar?"مراجعات الملفات":"Profile reviews"):(ar?"مراجعات الأدوار":"Role reviews")}</Link>)}</div></div>}
            </div>
          ) : slug === "events-jobs" ? (
            <div key={slug} className="tax-nav">
              <button className="tax-nav-toggle" data-active={inPublishing} aria-expanded={showPublishing}
                onClick={() => setPublishingExpanded(!showPublishing)}><Icon size={18}/>{name[i]}<ChevronDown size={15}/></button>
              {showPublishing && <div className="tax-nav-links"><div>
                {(["events", "jobs"] as const).map(view => <Link key={view} to={`/admin/events-jobs?view=${view}`}
                  aria-current={inPublishing && publishingView === view ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}>{view === "events" ? (ar ? "الفعاليات" : "Events") : (ar ? "فرص العمل" : "Job opportunities")}</Link>)}
              </div></div>}
            </div>
          ) : slug === "forms" ? (
            <div key={slug} className="tax-nav">
              <button className="tax-nav-toggle" data-active={inForms} aria-expanded={showForms} onClick={() => setFormsExpanded(!showForms)}>
                <Icon size={18} />{name[i]}<ChevronDown size={15} />
              </button>
              {showForms && <div className="tax-nav-links"><div>
                {formViews.map(([view, labels]) => <Link key={view} to={`/admin/forms?view=${view}`}
                  aria-current={inForms && activeFormsView === view ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}>{labels[i]}</Link>)}
              </div></div>}
            </div>
          ) : slug === "master-data" ? (
            <div key={slug} className="tax-nav">
              <button className="tax-nav-toggle" data-active={inMasterData} aria-expanded={showMasterData} onClick={() => setMasterExpanded(!showMasterData)}><Icon size={18}/>{name[i]}<ChevronDown size={15}/></button>
              {showMasterData && <div className="tax-nav-links"><div>
                {masterDataLinks.map(([view, labels]) => <Link key={view} to={`/admin/master-data?view=${view}`} aria-current={inMasterData && search.get("view") === view ? "page" : undefined} onClick={() => setMenuOpen(false)}>{labels[i]}</Link>)}
              </div></div>}
            </div>
          ) : (
            <NavLink key={slug} to={`/admin/${slug}`} onClick={() => setMenuOpen(false)}><Icon />{name[i]}</NavLink>
          ))}
        </nav>
      </aside>
      <main className="admin-main">
        <div key={section ?? "overview"} className={directory || ["privacy-cases","retention-rules","record-holds"].includes(section||"") || section==="assessments" || section==="assignments" || isMetricDirectory(section) || inTaxonomy || inMasterData || inForms || inPublishing || inReviews ? "admin-content admin-directory" : "admin-content"}>
        {forbidden ? <section><h1>{ar?"الوصول غير متاح":"Access unavailable"}</h1><Link to="/admin">{overview}</Link></section> : <>{!inReviews && !inTaxonomy && !inMasterData && !inForms && !inPublishing && <div className={directory || ["privacy-cases","retention-rules","record-holds"].includes(section||"") || section==="assessments" || section==="assignments" || isMetricDirectory(section) ? "admin-staff-heading" : "admin-banner"}>
          <h1>{current ? current.name[i] : overview}</h1>
          <p>{current ? current.scope[i] : ar ? "مساحة إدارة مطلوب من مجموعة ليجند" : "Matloob administration by Legend Group"}</p>
        </div>}
        {inReviews ? <Reviews key={reviewScope} scope={reviewScope}/> : inPublishing ? <Publishing key={publishingView} kind={publishingView}/> : inTaxonomy ? <Taxonomy/> : inMasterData ? <MasterData /> : inForms ?
          <FormsAdmin key={location.key}
            view={activeFormsView} initiallyUncategorized={search.get("category") === "uncategorized"} /> : section==="reports"?<Reports viewer={viewer}/>:section==="policies"?<AdminPolicies viewer={viewer}/>:section==="privacy-cases"?<PrivacyCases admin/>:section==="record-holds"||section==="retention-rules"?<Retention holds={section==="record-holds"}/>: section==="assessments" ? <Ratings key={viewer.id+location.search} viewer={viewer}/> : section==="payments" ? <Payments key={viewer.id} viewer={viewer}/> : section==="assignments" ? <Roster viewer={viewer}/> : directory ? <StaffAccess worker={section==="workers"} viewer={viewer.id}/> : section==="applications" && search.get("job") ? <StaffHiring key={search.get("job")} viewer={viewer} job={search.get("job")!}/> : isMetricDirectory(section) ? <MetricDirectory key={location.search} section={section} viewer={viewer}/> : current ? (
          <section className="admin-planned">
            <current.icon aria-hidden="true" />
            <h2>{ar ? "قسم قيد التخطيط" : "Planned workspace"}</h2>
            <p>{ar ? "ستتوفر أدوات هذا القسم في مرحلة لاحقة." : "Workflows for this section will be added in a later update."}</p>
            <Link to="/admin">{overview}</Link>
          </section>
        ) : <Overview viewer={viewer} refresh={refresh}/>}</>}
        </div>
      </main>
    </div>
  );
}

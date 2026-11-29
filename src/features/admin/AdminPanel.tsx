import { PageMenu } from "../../development/PageMenu";
import { useState } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router-dom";
import { ArrowUpRight, Globe2, LayoutDashboard, Menu } from "lucide-react";
import { usePreferences } from "../../stores/preferences";
import { adminSections } from "./sections";
import { StaffAccess } from "./StaffAccess";
import "./admin.css";

export function AdminPanel() {
  const { section } = useParams();
  const { locale, setLocale } = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const ar = locale === "ar";
  const i = ar ? 1 : 0;
  const current = adminSections.find(item => item.slug === section);
  const overview = ar ? "نظرة عامة" : "Overview";
  if (section && !current) return <Navigate replace to="/admin" />;

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <Link to="/admin" className="admin-brand" onClick={() => setMenuOpen(false)}>
          <img src="/brand/logo-mark.png" alt="" />
          <strong>{ar ? "مطلوب" : "Matloob"}</strong>
          <span>{ar ? "الإدارة" : "Administration"}</span>
        </Link>
        {import.meta.env.DEV && <PageMenu />}
        <button type="button" className="admin-language" onClick={() => setLocale(ar ? "en" : "ar")}>
          <Globe2 size={16} />{ar ? "English" : "العربية"}
        </button>
      </header>
      <aside className="admin-side">
        <button type="button" className="admin-menu" aria-controls="admin-nav" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}><Menu size={18} />{ar ? "القائمة" : "Menu"}</button>
        <nav id="admin-nav" aria-label={ar ? "أقسام الإدارة" : "Admin sections"} data-open={menuOpen}>
          <NavLink to="/admin" end onClick={() => setMenuOpen(false)}><LayoutDashboard />{overview}</NavLink>
          {adminSections.map(({ slug, name, icon: Icon }) => (
            <NavLink key={slug} to={`/admin/${slug}`} onClick={() => setMenuOpen(false)}><Icon />{name[i]}</NavLink>
          ))}
        </nav>
      </aside>
      <main className="admin-main">
        <div key={section ?? "overview"} className={section === "staff" ? "admin-content admin-directory" : "admin-content"}>
        <div className={section === "staff" ? "admin-staff-heading" : "admin-banner"}>
          <h1>{current ? current.name[i] : overview}</h1>
          <p>{current ? current.scope[i] : ar ? "مساحة إدارة مطلوب من مجموعة ليجند" : "Matloob administration by Legend Group"}</p>
        </div>
        {section === "staff" ? <StaffAccess /> : current ? (
          <section className="admin-planned">
            <current.icon aria-hidden="true" />
            <h2>{ar ? "قسم قيد التخطيط" : "Planned workspace"}</h2>
            <p>{ar ? "ستتوفر أدوات هذا القسم في مرحلة لاحقة." : "Workflows for this section will be added in a later update."}</p>
            <Link to="/admin">{overview}</Link>
          </section>
        ) : (
          <section>
            <h2>{ar ? "إعداد الإدارة" : "Administration setup"}</h2>
            <div className="admin-cards">
              {adminSections.slice(0, 2).map(({ slug, name, icon: Icon, scope }) => (
                <Link key={slug} to={`/admin/${slug}`}>
                  <Icon className="admin-card-icon" /><ArrowUpRight className="admin-arrow" />
                  <h3>{name[i]}</h3><p>{scope[i]}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
        </div>
      </main>
    </div>
  );
}

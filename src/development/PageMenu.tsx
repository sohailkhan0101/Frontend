import { useState } from "react";
import { LayoutGrid } from "lucide-react";
import { NavLink } from "react-router-dom";
import { Dialog } from "../components/ui/primitives";
import { allowsSection, type AdminIdentity } from "../features/admin/access";
import { adminSections } from "../features/admin/sections";
import { usePreferences } from "../stores/preferences";
import { screens, type ScreenId } from "./screens";

export function PageMenu({ viewer }: { viewer?: AdminIdentity }) {
  const [open, setOpen] = useState(false);
  const { locale, t } = usePreferences();
  const ar = locale === "ar";
  const title = ar ? "كل الصفحات" : "All pages";
  const previews = (ids: ScreenId[]) =>
    ids.map((id) => {
      const screen = screens.find((item) => item.id === id)!;
      return [`/preview/${id}`, t(screen.label)];
    });
  const groups = [
    {
      name: ar ? "التسجيل والملف الشخصي" : "Onboarding & profile",
      links: previews([
        "personal",
        "work",
        "questionnaire",
        "payment",
        "review",
        "confirmation",
        "profile",
      ]),
    },
    {
      name: ar ? "الحساب وتسجيل الدخول (OAuth)" : "Account & OAuth",
      links: [
        [
          "/login",
          ar ? "تسجيل الدخول · Google و Apple" : "Sign in · Google & Apple",
        ],
        [
          "/register",
          ar ? "إنشاء حساب · Google و Apple" : "Sign up · Google & Apple",
        ],
        [
          "/preview/signup",
          ar
            ? "معاينة التسجيل والتحقق من بيانات التواصل"
            : "Registration & contact verification preview",
        ],
        ["/phone-login", t("phoneLogin")],
        ...previews(["phone-otp"]),
        ["/forgot-password", t("forgotTitle")],
        ...previews(["reset-password"]),
        [
          "/change-password",
          ar
            ? "تغيير كلمة المرور (يتطلب تسجيل الدخول)"
            : "Change password (requires sign-in)",
        ],
        [
          "/preview/oauth-working",
          ar ? "OAuth · جارٍ تسجيل الدخول" : "OAuth · completing sign-in",
        ],
        [
          "/preview/oauth-email",
          ar ? "OAuth · تأكيد البريد" : "OAuth · email requested",
        ],
        [
          "/preview/oauth-failed",
          ar ? "OAuth · تعذّر تسجيل الدخول" : "OAuth · sign-in unsuccessful",
        ],
      ],
    },
    {
      name: ar ? "الوظائف والصفحات العامة" : "Jobs & public pages",
      links: [
        ["/jobs", t("jobsList")],
        [
          "/preview/jobs-signed-out",
          ar ? "الوظائف · زائر" : "Jobs · signed out",
        ],
        [
          "/preview/jobs-signed-in",
          ar ? "الوظائف · حساب عامل" : "Jobs · signed in",
        ],
        ...previews(["job-detail", "apply-gate", "jobs-states", "splash"]),
        ["/language", t("language")],
        ...previews(["states"]),
      ],
    },
    {
      name: ar ? "لوحة الإدارة" : "Admin panel",
      links: [
        ["/admin", ar ? "نظرة عامة" : "Overview"],
        ...adminSections.filter(section => viewer && allowsSection(viewer, section.slug)).map((section) => [
          `/admin/${section.slug}`,
          section.name[ar ? 1 : 0],
        ]),
      ],
    },
  ];
  return (
    <>
      <button
        className="public-lang-pill page-menu-trigger"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <LayoutGrid size={15} />
        {title}
      </button>
      {open && (
        <Dialog open onClose={() => setOpen(false)} title={title}>
          <nav aria-label={title} className="page-directory">
            {groups.map((group) => (
              <section key={group.name}>
                <h3>{group.name}</h3>
                {group.links.map(([to, label]) => (
                  <NavLink key={to} to={to} end onClick={() => setOpen(false)}>
                    {label}
                  </NavLink>
                ))}
              </section>
            ))}
          </nav>
        </Dialog>
      )}
    </>
  );
}

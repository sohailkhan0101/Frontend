import { guestPreview } from "../app/guestPreview";
import { useState } from "react";
import { LayoutGrid } from "lucide-react";
import { NavLink } from "react-router-dom";
import { Dialog } from "../components/ui/primitives";
import { adminSections } from "../features/admin/sections";
import { usePreferences } from "../stores/preferences";
import { screens, type ScreenId } from "./screens";

export function PageMenu({
  directory = false,
}: {
  directory?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { locale, t } = usePreferences();
  const ar = locale === "ar";
  const title = ar ? "كل الصفحات" : "All pages";
  const previews = (ids: ScreenId[]) =>
    ids.map((id) => {
      const screen = screens.find((item) => item.id === id)!;
      return [`/${id}`, t(screen.label)];
    });
  const groups = [
    {
      name: ar ? "التسجيل والملف الشخصي" : "Onboarding & profile",
      links: [
        ...previews([
          "personal",
          "work",
          "questionnaire",
          "payment",
          "review",
          "confirmation",
          "profile",
        ]),
        ["/profile/reviews", ar ? "مراجعاتي" : "My reviews"],
        ["/policy/terms", t("terms")],
        ["/policy/privacy", t("privacy")],
      ],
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
          "/signup",
          ar
            ? "معاينة التسجيل والتحقق من بيانات التواصل"
            : "Registration & contact verification preview",
        ],
        ["/email-verification", ar ? "التحقق من البريد الإلكتروني" : "Verify email"],
        ["/phone-verification", ar ? "التحقق من الهاتف" : "Verify phone number"],
        ["/phone-login", t("phoneLogin")],
        ...previews(["phone-otp"]),
        ["/forgot-password", t("forgotTitle")],
        ...previews(["reset-password"]),
        ["/change-password", ar ? "تغيير كلمة المرور" : "Change password"],
        [
          "/oauth-working",
          ar ? "OAuth · جارٍ تسجيل الدخول" : "OAuth · completing sign-in",
        ],
        [
          "/oauth-email",
          ar ? "OAuth · تأكيد البريد" : "OAuth · email requested",
        ],
        [
          "/oauth-failed",
          ar ? "OAuth · تعذّر تسجيل الدخول" : "OAuth · sign-in unsuccessful",
        ],
      ],
    },
    {
      name: ar ? "الوظائف والصفحات العامة" : "Jobs & public pages",
      links: [
        ["/events", ar ? "الفعاليات" : "Events"],
        ["/jobs", t("jobsList")],
        ["/notifications",ar?"الإشعارات":"Notifications"],
        ["/my-policies",ar?"سياساتي وخياراتي":"My policies and choices"],
        ["/policy-history",ar?"سجل قراراتي":"My decision history"],
        ["/privacy-requests",ar?"طلبات الخصوصية":"My privacy requests"],
        ["/policies",ar?"السياسات":"Policies"],
        ["/assignments", ar?"تكليفاتي":"My assignments"],
        ["/assignments/updates", ar?"تحديثات التكليفات":"Assignment updates"],
        ["/applications", ar?"طلباتي":"My applications"],
        ["/invitations", ar?"الدعوات":"Invitations"],
        ["/jobs-signed-out", ar ? "الوظائف · زائر" : "Jobs · signed out"],
        ["/jobs-signed-in", ar ? "الوظائف · حساب عامل" : "Jobs · signed in"],
        ...previews(["job-detail", "apply-gate", "jobs-states", "splash"]),
        ["/language", t("language")],
        ...previews(["states"]),
      ],
    },
    {
      name: ar ? "لوحة الإدارة" : "Admin panel",
      links: [
        ["/admin", ar ? "نظرة عامة" : "Overview"],
        ...adminSections.map((section) => [
          `/admin/${section.slug}`,
          section.name[ar ? 1 : 0],
        ]),
      ],
    },
  ];
  const links = (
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
  );
  if (directory) return links;
  if (!guestPreview)
    return (
      <a className="public-lang-pill" href="/preview">
        <LayoutGrid size={15} />
        {title}
      </a>
    );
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
          <NavLink to="/" onClick={() => setOpen(false)}>
            {title}
          </NavLink>
          {links}
        </Dialog>
      )}
    </>
  );
}

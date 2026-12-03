import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { dashboard } from "../../api/admin-staff.api";
import { usePreferences } from "../../stores/preferences";
import type { AdminIdentity } from "./access";

const metrics = [
  [
    "registrations",
    "Worker registrations",
    "تسجيلات العاملين",
    "workers",
    "worker.access_manage",
  ],
  [
    "pending_profile_reviews",
    "Pending profile reviews",
    "مراجعات الملفات المعلقة",
    "reviews?scope=profile&status=pending_review",
    "profile.review",
  ],
  [
    "pending_role_reviews",
    "Pending role reviews",
    "مراجعات الأدوار المعلقة",
    "reviews?scope=role&status=pending_review",
    "role.review",
  ],
  [
    "published_jobs",
    "Published jobs",
    "الوظائف المنشورة",
    "events-jobs?view=jobs&status=published",
    "job.manage",
  ],
  [
    "applications",
    "Applications",
    "طلبات التوظيف",
    "applications",
    "application.review",
  ],
  [
    "staffing",
    "Staffing",
    "تغطية الورديات",
    "reports",
    "operational_report.read",
  ],
  [
    "payment_records",
    "Payment records",
    "سجلات المدفوعات",
    "payments",
    "payment.read",
  ],
  [
    "draft_policies",
    "Draft policies",
    "مسودات السياسات",
    "policies?status=draft",
    "policy.manage",
  ],
] as const;
export function Overview({
  viewer,
  refresh,
}: {
  viewer: AdminIdentity;
  refresh: number;
}) {
  const { locale } = usePreferences(),
    ar = locale === "ar";
  const [data, setData] = useState<Awaited<ReturnType<typeof dashboard>>>();
  const [error, setError] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError(false);
    dashboard()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [refresh, attempt]);
  if (error)
    return (
      <p role="alert">
        {ar ? "تعذر تحميل الإحصاءات." : "Overview unavailable."}{" "}
        <button onClick={() => retry((n) => n + 1)}>
          {ar ? "إعادة المحاولة" : "Retry"}
        </button>
      </p>
    );
  if (!data)
    return <p role="status">{ar ? "جارٍ التحميل…" : "Loading overview…"}</p>;
  if (!Object.keys(data).length)
    return (
      <p>
        {ar
          ? "لا توجد إحصاءات متاحة لهذا الحساب."
          : "No overview metrics are available for this account."}
      </p>
    );
  return (
    <div className="admin-cards overview-metrics">
      {metrics.map(([key, en, arabic, to, permission]) => {
        const value = data[key];
        if (value === undefined) return null;
        const content = (
          <>
            <h3>{ar ? arabic : en}</h3>
            {typeof value === "number" ? (
              <strong>{value.toLocaleString(locale)}</strong>
            ) : (
              <dl>
                {[
                  [ar ? "مطلوب" : "Required", value.required_slots],
                  [ar ? "معين" : "Assigned", value.assigned_slots],
                  [ar ? "معلق" : "Pending", value.pending_slots],
                ].map(([label, count]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{count.toLocaleString(locale)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        );
        return viewer.permissions.includes(permission) ? (
          <Link key={key} to={"/admin/" + to}>
            {content}
            <ArrowUpRight className="admin-arrow" />
          </Link>
        ) : (
          <div className="admin-planned" key={key}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

import type { ReactNode } from "react";
import { ChevronDown, GraduationCap, Award } from "lucide-react";
import { usePreferences } from "../../stores/preferences";

/** Optional fields share one page; expanding a section never advances a step. */
export function OptionalSection({
  id,
  title,
  body,
  count,
  children,
}: {
  id: string;
  title: string;
  body: string;
  count: number;
  children: ReactNode;
}) {
  const { t } = usePreferences();
  return (
    <details className="optional-section" id={id}>
      <summary>
        <span className="optional-section-icon">
          {id === "education" ? <GraduationCap size={20} /> : <Award size={20} />}
        </span>
        <span className="optional-section-copy">
          <strong>{title}</strong>
          <small>{body}</small>
        </span>
        <span className="optional-section-count">
          {count ? `${count} ${t("entriesAdded")}` : t("optional")}
        </span>
        <ChevronDown size={18} className="optional-section-chevron" />
      </summary>
      <div className="optional-section-body">{children}</div>
    </details>
  );
}

import { guestPreview } from "../../../app/guestPreview";
import { useQuery } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router-dom";
import { usePreferences } from "../../../stores/preferences";
import { AccountShell } from "../../../layouts/Header";
import { Button } from "../../../components/ui/primitives";
import { publishedPolicies, policyText } from "./policies";

export function PolicyLinks({
  preview = false,
  versions = {},
}: {
  preview?: boolean;
  versions?: Record<string, string>;
}) {
  const { t, locale } = usePreferences();
  return (
    <div className="legal-links">
      {(["terms", "privacy"] as const).map((kind) => {
        const version = versions[kind];
        const query = preview
          ? "?preview=1"
          : version
            ? "?version=" + encodeURIComponent(version)
            : "";
        return (
          <a
            className="text-link"
            key={kind}
            href={
              (preview ? "/preview/policy/" : "/policy/") + kind + query + (query ? "&" : "?") + "lang=" + locale
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            {t(kind)}
          </a>
        );
      })}
    </div>
  );
}
function paragraphs(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (!value || typeof value !== "object") return [];
  const node = value as { text?: string; content?: unknown[]; type?: string };
  if (typeof node.text === "string") return [node.text];
  const parts = Array.isArray(node.content)
    ? node.content.flatMap(paragraphs)
    : [];
  return node.type === "paragraph" || node.type === "heading"
    ? [parts.join("")]
    : parts;
}
export function PolicyPage() {
  const { kind } = useParams(),
    [params] = useSearchParams(),
    preferences = usePreferences();
  const locale =
    params.get("lang") === "en"
      ? "en"
      : params.get("lang") === "ar"
        ? "ar"
        : preferences.locale;
  const t = preferences.t;
  const preview = guestPreview,
    version = params.get("version");
  const query = useQuery({
    queryKey: ["policy-document", kind, locale, version],
    enabled: !preview,
    queryFn: async () => {
      const id =
        version ??
        (await publishedPolicies()).find((d) =>
          kind === "terms"
            ? d.document_type === "terms_of_use"
            : ["privacy_policy", "privacy_notice"].includes(d.document_type),
        )?.version_id;
      return id ? policyText(id, locale) : null;
    },
  });
  return (
    <AccountShell>
      <article className="form-stack">
        <h1>
          {(locale === "ar" ? query.data?.title_ar : query.data?.title_en) ||
            t(kind === "terms" ? "terms" : "privacy")}
        </h1>
        {preview ? (
          <>
            <p>{locale === "ar" ? "مثال للمعاينة" : "Preview example"}</p>
            <p>
              {kind === "terms"
                ? locale === "ar"
                  ? "حافظ على دقة معلومات ملفك الشخصي."
                  : "Keep your profile information accurate."
                : locale === "ar"
                  ? "يستخدم فريق المراجعة بيانات التسجيل لتقييم ملفك الشخصي."
                  : "The review team uses registration information to assess your profile."}
            </p>
          </>
        ) : query.isError ? (
          <Button onClick={() => void query.refetch()}>{t("retry")}</Button>
        ) : query.isPending ? (
          <p>{t("working")}</p>
        ) : query.data ? (
          paragraphs(query.data.content).map((line, i) => <p key={i}>{line}</p>)
        ) : (
          <p>{t("liveLegalPending")}</p>
        )}
      </article>
    </AccountShell>
  );
}

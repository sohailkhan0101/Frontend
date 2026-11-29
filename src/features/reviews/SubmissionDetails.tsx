import { useCallback, type ReactNode } from "react";
import { DocumentPreview } from "../../components/forms/DocumentPreview";
import type { AdminStore, Review } from "./data";
import type { Field } from "./snapshot";

type Evidence = { store: AdminStore; reviewId: string };
const steps = [
  {
    en: "Personal details",
    ar: "البيانات الشخصية",
    groups: [
      "identity_document",
      "personal",
      "personal_details",
      "contact",
      "progress",
      "health_declaration",
    ],
  },
  {
    en: "Work and qualifications",
    ar: "العمل والمؤهلات",
    groups: [
      "work_preferences",
      "role",
      "role_preference",
      "forms",
      "languages",
      "education",
      "educations",
      "documents",
    ],
  },
  {
    en: "Payment details",
    ar: "بيانات الدفع",
    groups: [
      "payment",
      "payment_details",
      "payment_method",
      "bank_account",
      "bank_accounts",
    ],
  },
];
function EvidencePreview({
  store,
  reviewId,
  submission,
  field,
  name,
}: Evidence & { submission: string; field: Field; name: string }) {
  const file = field.file!;
  const loadFile = useCallback(
    () =>
      file.response
        ? store.formFile(file.response, file.id)
        : store.document(reviewId, file.id, submission),
    [store, reviewId, submission, file.response, file.id],
  );
  return (
    <DocumentPreview
      showName
      name={name}
      loadFile={loadFile}
      allowDownload={false}
    />
  );
}

export function SubmissionDetails({
  fields,
  submission,
  ar,
  bank,
  requestEducationChange,
  ...evidence
}: Evidence & {
  fields: Field[];
  submission: string;
  ar: boolean;
  bank?: ReactNode;
  requestEducationChange?: (field: Field) => void;
}) {
  const sections = [
    ...steps,
    {
      en: "Additional details",
      ar: "بيانات إضافية",
      groups: [...new Set(fields.map((f) => f.key.split(".")[0]))].filter(
        (k) => !steps.some((s) => s.groups.includes(k)),
      ),
    },
  ];
  return (
    <>
      {sections.map((s, i) => {
        const ordered = s.groups.flatMap((k) =>
          fields.filter((f) => f.key.split(".")[0] === k),
        );
        if (!ordered.length && !(i === 2 && bank)) return null;
        const title = ar ? s.ar : s.en;
        return (
          <section className="review-step" key={s.en}>
            <h2>{title}</h2>
            {[...new Set(ordered.map((f) => f.group))].map((group) => (
              <div className="review-subsection" key={group}>
                {group !== title && <h3>{group}</h3>}
                <dl className="review-fields">
                  {ordered
                    .filter((f) => f.group === group)
                    .map((f) => (
                      <div key={f.key}>
                        <dt>{f.title}</dt>
                        <dd>
                          {f.file ? (
                            <EvidencePreview
                              {...evidence}
                              submission={submission}
                              field={f}
                              name={f.file.response ? f.value : f.title}
                            />
                          ) : (
                            <bdi>{f.value}</bdi>
                          )}
                          {requestEducationChange &&
                            f.educationKey &&
                            f.target && (
                              <button
                                className="review-link"
                                type="button"
                                onClick={() => requestEducationChange(f)}
                              >
                                {ar ? "طلب تعديل" : "Request change"}
                              </button>
                            )}
                        </dd>
                      </div>
                    ))}
                </dl>
              </div>
            ))}
            {i === 2 && bank}
          </section>
        );
      })}
    </>
  );
}

export function SubmissionChanges({
  changes,
  fields,
  priorFields,
  submission,
  previous,
  ar,
  ...evidence
}: Evidence & {
  changes: NonNullable<Review["changes"]>;
  fields: Field[];
  priorFields: Field[];
  submission: string;
  previous?: string;
  ar: boolean;
}) {
  return (
    <div className="review-table-wrap">
      <table className="review-detail-table">
        <thead>
          <tr>
            <th>{ar ? "الحقل" : "Field"}</th>
            <th>{ar ? "التقديم السابق" : "Previous submission"}</th>
            <th>{ar ? "هذا التقديم" : "This submission"}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((d, i) => {
            const path = d.path.join(".");
            const current = fields.filter((f) => f.changePaths.includes(path)),
              prior = priorFields.filter((f) => f.changePaths.includes(path));
            const label = current[0] ?? prior[0];
            function cell(
              matches: Field[],
              fallback: Field | undefined,
              value: unknown,
              version?: string,
            ) {
              if (value == null) return "—";
              const files = matches.filter((f) => f.file);
              if (files.length && version)
                return files.map((f) => (
                  <EvidencePreview
                    key={f.key}
                    {...evidence}
                    submission={version}
                    field={f}
                    name={f.file?.response ? f.value : f.format(value)}
                  />
                ));
              return (
                <bdi>
                  {(matches[0] ?? fallback)?.format(value) ??
                    (ar ? "غير متاح" : "Unavailable")}
                </bdi>
              );
            }
            return (
              <tr key={i}>
                <th scope="row">
                  {label?.title ?? (ar ? "حقل مقدم" : "Submitted field")}
                  <small>{label?.group}</small>
                </th>
                <td>{cell(prior, current[0], d.before, previous)}</td>
                <td>{cell(current, prior[0], d.after, submission)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

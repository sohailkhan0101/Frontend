import { Plus, X } from "lucide-react";
import { Select } from "../../../components/ui/Select";
import {
  collections,
  detailLabel,
  field,
  label,
  referenceFields,
  type Row,
} from "./catalogue";
import { roleGroups, type Group, type Links } from "./roleAssociations";
import type { Choices } from "./Editor";

export function RoleLinks({ links, ar }: { links: Links; ar: boolean }) {
  return (
    <>
      {roleGroups.map((c) => {
        const rows = (links[c] ?? []).filter(
          (row) => c !== "aliases" || row.locale === (ar ? "ar" : "en"),
        );
        return (
          <div
            key={c}
            className={c === "aliases" ? "tax-alternative-names" : undefined}
          >
            <dt>{collections[c][Number(ar)]}</dt>
            <dd>
              {rows.length ? (
                <ul className="tax-values">
                  {rows.map((row) => (
                    <li key={row.id}>
                      {c === "aliases"
                        ? field(row, "alias_term")
                        : detailLabel(row, ar) ||
                          detailLabel(row, ar, "related_name") ||
                          "—"}
                      {c === "skills" && (
                        <small>
                          {" "}
                          ·{" "}
                          {row.is_core
                            ? ar
                              ? "أساسية"
                              : "Core"
                            : ar
                              ? "إضافية"
                              : "Additional"}
                        </small>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                "—"
              )}
            </dd>
          </div>
        );
      })}
    </>
  );
}

export function RoleLinkFields({
  links,
  choices,
  ar,
  change,
}: {
  links: Links;
  choices: Choices;
  ar: boolean;
  change: (next: Links) => void;
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const replace = (c: Group, rows: Row[]) => change({ ...links, [c]: rows });
  return (
    <>
      {roleGroups.map((c) => {
        const rows = links[c] ?? [];
        const title = collections[c][Number(ar)];
        const update = (id: string, values: Partial<Row>) =>
          replace(
            c,
            rows.map((row) =>
              row.id === id ? ({ ...row, ...values } as Row) : row,
            ),
          );
        return (
          <fieldset key={c} className="tax-link-fields">
            <legend>{title}</legend>
            {rows.map((row, i) => (
              <div key={row.id} className="tax-link-row">
                {c === "aliases" ? (
                  <>
                    <Select
                      label={t("Language", "اللغة")}
                      value={field(row, "locale")}
                      onValueChange={(locale) => update(row.id, { locale })}
                    >
                      <option value="en">English</option>
                      <option value="ar">العربية</option>
                    </Select>
                    <label>
                      {t("Alternative name", "اسم بديل")}
                      <input
                        required
                        maxLength={255}
                        dir="auto"
                        value={field(row, "alias_term")}
                        onChange={(e) =>
                          update(row.id, { alias_term: e.target.value })
                        }
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <Select
                      label={title + " " + (i + 1)}
                      hideLabel
                      value={field(row, referenceFields[c])}
                      onValueChange={(value) =>
                        update(row.id, { [referenceFields[c]]: value })
                      }
                    >
                      <option value="">{t("Choose…", "اختر…")}</option>
                      {row[referenceFields[c]] &&
                        !choices[c]?.some(
                          (r) => r.id === row[referenceFields[c]],
                        ) && (
                          <option value={field(row, referenceFields[c])}>
                            {label(row, ar, "related_name")}
                          </option>
                        )}
                      {choices[c]
                        ?.filter(
                          (r) =>
                            r.is_active || r.id === row[referenceFields[c]],
                        )
                        .map((r) => (
                          <option
                            key={r.id}
                            value={r.id}
                            disabled={
                              !r.is_active ||
                              rows.some(
                                (other) =>
                                  other.id !== row.id &&
                                  other[referenceFields[c]] === r.id,
                              )
                            }
                          >
                            {label(r, ar)}
                          </option>
                        ))}
                    </Select>
                    {c === "skills" && (
                      <label className="tax-check">
                        <input
                          type="checkbox"
                          checked={!!row.is_core}
                          onChange={(e) =>
                            update(row.id, { is_core: e.target.checked })
                          }
                        />
                        {t("Core skill", "مهارة أساسية")}
                      </label>
                    )}
                  </>
                )}
                <button
                  type="button"
                  className="tax-row-remove"
                  aria-label={
                    t("Remove", "إزالة") + " · " + title + " " + (i + 1)
                  }
                  onClick={() =>
                    replace(
                      c,
                      rows.filter((r) => r.id !== row.id),
                    )
                  }
                >
                  <X size={16} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="tax-add"
              aria-label={t("Add", "إضافة") + " · " + title}
              onClick={() =>
                replace(c, [
                  ...rows,
                  {
                    id: crypto.randomUUID(),
                    ...(c === "aliases"
                      ? { locale: ar ? "ar" : "en", alias_term: "" }
                      : {}),
                  },
                ])
              }
            >
              <Plus size={14} />
              {t("Add", "إضافة")}
            </button>
          </fieldset>
        );
      })}
    </>
  );
}

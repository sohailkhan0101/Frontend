import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Select } from "../../../components/ui/Select";
import {
  collections,
  field,
  label,
  related,
  type Collection,
  type Row,
  type Store,
} from "./catalogue";
import type { ReactNode } from "react";

type Props = {
  role: string;
  store: Store;
  ar: boolean;
  manage: boolean;
  links?: Partial<Record<Collection, Row[]>>;
  add(c: Collection): void;
  actions(row: Row, c: Collection): ReactNode;
  feedback(error: unknown): ReactNode;
};

export function RoleLinks(props: Props) {
  const [term, setTerm] = useState<(typeof related)[number]>("skills");
  const i = Number(props.ar);
  return (
    <div className="tax-link-lists">
      <LinkList
        {...props}
        collection="aliases"
        title={collections.aliases[i]}
      />
      <LinkList
        {...props}
        collection={term}
        title={props.ar ? "العناصر المرتبطة" : "Related terms"}
      >
        <Select
          label={props.ar ? "نوع المصطلح" : "Term type"}
          hideLabel
          value={term}
          onValueChange={(v) => setTerm(v as typeof term)}
        >
          {related.map((k) => (
            <option key={k} value={k}>
              {collections[k][i]}
            </option>
          ))}
        </Select>
      </LinkList>
    </div>
  );
}
function LinkList({
  role,
  store,
  ar,
  manage,
  links,
  add,
  actions,
  feedback,
  collection,
  title,
  children,
}: Props & { collection: Collection; title: string; children?: ReactNode }) {
  const query = useQuery({
    queryKey: ["catalogue", "role-links", role, collection],
    enabled: manage,
    queryFn: () => store.list(collection, {}, role),
  });
  const rows = manage ? query.data?.rows : links?.[collection];
  const alias = collection === "aliases";
  const addLabel = alias
    ? ar
      ? "إضافة اسم بديل"
      : "Add name"
    : ar
      ? "ربط مصطلح"
      : "Link term";
  return (
    <section className="tax-linked-section">
      <header>
        <h2>{title}</h2>
        {children}
        {manage && (
          <button className="tax-add" onClick={() => add(collection)}>
            <Plus size={16} />
            {addLabel}
          </button>
        )}
      </header>
      {query.isError ? (
        feedback(query.error)
      ) : !rows ? (
        <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : rows.length ? (
        <ul>
          {rows.map((r) => (
            <li key={r.id}>
              <div>
                <strong>
                  {alias
                    ? field(r, "alias_term")
                    : label(r, ar, "related_name") || label(r, ar)}
                </strong>
                {alias && (
                  <small>{r.locale === "ar" ? "العربية" : "English"}</small>
                )}
                {collection === "skills" && (
                  <small>
                    {r.is_core
                      ? ar
                        ? "أساسية"
                        : "Core"
                      : ar
                        ? "إضافية"
                        : "Additional"}
                  </small>
                )}
              </div>
              {actions(r, collection)}
            </li>
          ))}
        </ul>
      ) : (
        <p>{ar ? "لا توجد عناصر مرتبطة." : "No entries linked yet."}</p>
      )}
    </section>
  );
}

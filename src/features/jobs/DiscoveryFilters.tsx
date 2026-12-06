import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Named } from "../../api/discovery.api";
import { useDiscoveryText } from "./discoveryUi";

export function LookupFilter({
  title,
  items,
  selected,
  choose,
}: {
  title: string;
  items: Named[];
  selected: string[];
  choose: (item: Named) => void;
}) {
  const { name, say, t } = useDiscoveryText();
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(8);
  const matches = items.filter((item) =>
    [item.name_en, item.name_ar].some((v) =>
      v?.toLowerCase().includes(search.trim().toLowerCase()),
    ),
  );
  return (
    <details className="jobs-filter-group">
      <summary>
        {title}
        {!!selected.length && <small>{selected.length}</small>}
        <ChevronDown size={16} />
      </summary>
      <input
        type="search"
        className="jobs-filter-search"
        aria-label={say("Search", "بحث") + " · " + title}
        placeholder={say("Search", "بحث") + " · " + title}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setLimit(8);
        }}
      />
      <div className="jobs-filter-options">
        {matches.slice(0, limit).map((item) => (
          <label key={item.id}>
            <input
              type="checkbox"
              aria-label={title + " · " + name(item)}
              checked={selected.includes(item.id)}
              onChange={() => choose(item)}
            />
            {name(item)}
          </label>
        ))}
      </div>
      {!matches.length && <p>{t("noFilterOptions")}</p>}
      {matches.length > limit && (
        <button onClick={() => setLimit(limit + 8)}>
          {say("More options", "عرض المزيد")}
        </button>
      )}
    </details>
  );
}

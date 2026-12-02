import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import {
  discoveryApi,
  type FilterKind,
  type Named,
} from "../../api/discovery.api";
import { referenceDataApi } from "../../api/reference-data.api";
import { ReadState, useDiscoveryText, discoveryQuery } from "./discoveryUi";

type Props = {
  title: string;
  value: string;
  choose: (v: Named | null) => void;
};
function Choices({ items, title, value, choose }: { items: Named[] } & Props) {
  const { name } = useDiscoveryText();
  return (
    <div className="jobs-filter-options">
      {items.map((item) => (
        <label key={item.id}>
          <input
            type="checkbox"
            checked={value === item.id}
            onChange={() => choose(value === item.id ? null : item)}
            aria-label={title + " · " + name(item)}
          />
          {name(item)}
        </label>
      ))}
    </div>
  );
}
function Lookup({
  kind,
  region,
  ...props
}: Props & { kind: FilterKind | "regions" | "cities"; region?: string }) {
  const { t, say } = useDiscoveryText();
  const [search, setSearch] = useState("");
  const location = kind === "regions" || kind === "cities";
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const country = useQuery({
    ...discoveryQuery,
    enabled: location,
    queryKey: ["job-filter-country", "SA"],
    queryFn: async ({ signal }) => {
      const { countries } = await referenceDataApi.countries(
        signal,
        "Saudi Arabia",
      );
      const saudi = countries.find((item) => item.iso2.toUpperCase() === "SA");
      if (!saudi) throw new Error("Saudi Arabia is unavailable");
      return saudi.id;
    },
  });
  const lookup = useInfiniteQuery({
    ...discoveryQuery,
    enabled: !location,
    queryKey: ["public-job-options", kind, term],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      discoveryApi.options(kind as FilterKind, term, pageParam, signal),
    getNextPageParam: (last) =>
      last.pagination.has_next ? last.pagination.page + 1 : undefined,
  });
  const places = useQuery({
    ...discoveryQuery,
    enabled: location && !!country.data && term.length >= 2,
    queryKey: ["job-places", kind, country.data, region, term],
    queryFn: async ({ signal }) => {
      if (!country.data || term.length < 2) return [];
      const items =
        kind === "regions"
          ? (await referenceDataApi.regions(country.data, signal, term)).regions
          : (
              await referenceDataApi.cities(
                country.data,
                region || undefined,
                signal,
                term,
              )
            ).cities;
      return items.slice(0, 8);
    },
  });
  const result = location ? places : lookup;
  const items = location
    ? places.data
    : lookup.data?.pages.flatMap((page) => page.items);
  return (
    <>
      <input
        className="jobs-filter-search"
        type="search"
        maxLength={255}
        placeholder={say("Search", "بحث") + " · " + props.title}
        aria-label={say("Search", "بحث") + " · " + props.title}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {location && country.isError ? (
        <ReadState error={country.error} retry={country.refetch} />
      ) : location && search.trim().length < 2 ? (
        <p>
          {say(
            "Type at least two characters to search.",
            "اكتب حرفين على الأقل للبحث.",
          )}
        </p>
      ) : term !== search.trim() || result.isPending || result.isError ? (
        <ReadState error={result.error} retry={result.refetch} />
      ) : items?.length ? (
        <Choices {...props} items={items} />
      ) : (
        <p>{t("noFilterOptions")}</p>
      )}
      {!location && kind !== "roles" && lookup.hasNextPage && (
        <button
          disabled={lookup.isFetchingNextPage}
          onClick={() => void lookup.fetchNextPage()}
        >
          {say("More options", "عرض المزيد")}
        </button>
      )}
    </>
  );
}
export function LookupFilter(
  props: Props & { kind: FilterKind | "regions" | "cities"; region?: string },
) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="jobs-filter-group"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {props.title}
        {props.value && <small>1</small>}
        <ChevronDown size={16} />
      </summary>
      {open && <Lookup {...props} />}
    </details>
  );
}

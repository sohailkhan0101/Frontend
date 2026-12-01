import { useState } from "react";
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
  const { t, name, say } = useDiscoveryText();
  const [search, setSearch] = useState("");
  const location = kind === "regions" || kind === "cities";
  const lookup = useInfiniteQuery({
    ...discoveryQuery,
    enabled: !location,
    queryKey: ["public-job-options", kind, search],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      discoveryApi.options(
        kind as FilterKind,
        search.trim(),
        pageParam,
        signal,
      ),
    getNextPageParam: (last) =>
      last.pagination.has_next ? last.pagination.page + 1 : undefined,
  });
  const places = useQuery({
    ...discoveryQuery,
    enabled: location,
    queryKey: ["job-places", kind, region],
    queryFn: async ({ signal }) =>
      kind === "regions"
        ? (await referenceDataApi.regions(undefined, signal)).regions
        : (
            await referenceDataApi.cities(
              undefined,
              region || undefined,
              signal,
            )
          ).cities,
  });
  const result = location ? places : lookup;
  const items = location
    ? places.data?.filter((i) =>
        [name(i), i.name_en, i.name_ar].some((n) =>
          n?.toLowerCase().includes(search.trim().toLowerCase()),
        ),
      )
    : lookup.data?.pages.flatMap((p) => p.items);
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
      {result.isPending || result.isError ? (
        <ReadState error={result.error} retry={result.refetch} />
      ) : items?.length ? (
        <Choices {...props} items={items} />
      ) : (
        <p>{t("noFilterOptions")}</p>
      )}
      {!location && lookup.hasNextPage && (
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

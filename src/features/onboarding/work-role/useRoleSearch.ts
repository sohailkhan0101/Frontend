import { useInfiniteQuery } from "@tanstack/react-query";
import { ApiError, apiError } from "../../../api/client";
import { taxonomyApi } from "../../../api/taxonomy.api";

export function useRoleSearch(search: string) {
  const term = search.trim();
  const query = useInfiniteQuery({
    enabled: true,
    refetchOnWindowFocus: false,
    queryKey: ["taxonomy", "roles", term],
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => {
      const page = await taxonomyApi.roles(term, pageParam, 24, signal);
      const { pagination } = page;
      if (
        pagination.page !== pageParam ||
        (pagination.has_next &&
          (!page.items.length || pageParam >= pagination.total_pages))
      ) {
        throw new ApiError("invalid_response");
      }
      return page;
    },
    getNextPageParam: ({ pagination }) =>
      pagination.has_next ? pagination.page + 1 : undefined,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  return {
    roles: [...new Map(items.map((role) => [role.id, role])).values()],
    loading: query.isFetching,
    error: query.error ? apiError(query.error) : null,
    hasNextPage: query.hasNextPage,
    loadNextPage: query.fetchNextPage,
    retry: query.isFetchNextPageError
      ? () => void query.fetchNextPage()
      : () => void query.refetch(),
  };
}

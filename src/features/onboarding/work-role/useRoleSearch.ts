import { useEffect, useState } from "react";
import { ApiError, apiError } from "../../../api/client";
import { searchRoles, type TaxonomyRole } from "../../../api/taxonomy.api";
export function useRoleSearch(search: string) {
  const [result, setResult] = useState<{
    search: string;
    roles: TaxonomyRole[];
    loading: boolean;
    error: ApiError | null;
  }>({ search, roles: [], loading: true, error: null });
  const [catalog, setCatalog] = useState<TaxonomyRole[]>([]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setResult({ search, roles: [], loading: true, error: null });
    void searchRoles(search, controller.signal, true)
      .then((roles) => {
        if (!controller.signal.aborted) {
          setResult({ search, roles, loading: false, error: null });
          if (!search.trim()) setCatalog(roles);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({
            search,
            roles: [],
            loading: false,
            error: apiError(error),
          });
      });
    return () => controller.abort();
  }, [search, attempt]);
  return {
    catalog: catalog.length ? catalog : result.roles,
    error: result.search === search ? result.error : null,
    roles: result.search === search ? result.roles : [],
    loading: result.search !== search || result.loading,
    retry: () => setAttempt((value) => value + 1),
  };
}

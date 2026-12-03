import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  referenceDataApi,
  workerReferenceApi,
  type LocationOption,
} from "../../../api/reference-data.api";
import { Button, Select, Dialog } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";

type LocationField = "nationality" | "residence" | "region" | "city";
export function LocationFields({
  values,
  onChange,
  errors = {},
  source = referenceDataApi,
}: {
  values: Record<string, string>;
  errors?: Record<string, string | undefined>;
  source?: typeof referenceDataApi;
  onChange: (
    field: LocationField,
    value: string,
    option?: LocationOption,
  ) => void;
}) {
  const { t, locale } = usePreferences();
  const dataScope =
    source === referenceDataApi ? "reference-data" : "preview-location-data";
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const matches = useQuery({
    queryKey: ["location-search", search],
    enabled: searchOpen && !!search,
    queryFn: ({ signal }) => workerReferenceApi.searchLocations(search, signal),
  });
  const countries = useQuery({
    queryKey: [dataScope, "countries"],
    queryFn: ({ signal }) => source.countries(signal),
    enabled: true,
    staleTime: 300_000,
  });
  const countryId = countries.data?.countries.find(
    (item) => item.id === values.residence,
  )?.id;
  const regions = useQuery({
    queryKey: [dataScope, "regions", countryId],
    queryFn: ({ signal }) => source.regions(countryId!, signal),
    enabled: !!countryId,
    staleTime: 300_000,
  });
  const regionId = regions.data?.regions.find(
    (item) => item.id === values.region && item.country_id === countryId,
  )?.id;
  const countryOnly =
    !!countryId && regions.isSuccess && !regions.data.regions.length;
  const cities = useQuery({
    queryKey: [dataScope, "cities", countryId, regionId],
    queryFn: ({ signal }) => source.cities(countryId!, regionId!, signal),
    enabled: !!countryId && (!!regionId || countryOnly),
    staleTime: 300_000,
  });
  function field(
    name: LocationField,
    options: LocationOption[],
    loading: boolean,
    error: boolean,
    retry: () => void,
    prerequisite?: string,
  ) {
    const placeholder =
      prerequisite ||
      (loading
        ? t("working")
        : error
          ? t("locationLoadError")
          : options.length
            ? t("select")
            : t("locationEmpty"));
    return (
      <div>
        <Select
          label={t(name)}
          error={errors[name]}
          required
          searchable
          value={values[name] || ""}
          disabled={!!prerequisite || loading || error || !options.length}
          hint={prerequisite || (error ? t("locationLoadError") : undefined)}
          onValueChange={(value) => {
            onChange(
              name,
              value,
              options.find((option) => option.id === value),
            );
            if (name === "residence") {
              onChange("region", "");
              onChange("city", "");
            } else if (name === "region") onChange("city", "");
          }}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {locale === "ar"
                ? option.name_ar || option.name_en
                : option.name_en}
            </option>
          ))}
        </Select>
        {error && !prerequisite && (
          <Button
            variant="ghost"
            onClick={retry}
            disabled={loading}
            aria-label={`${t("retry")}: ${t(name)}`}
          >
            {t("retry")}
          </Button>
        )}
      </div>
    );
  }
  const countryOptions = countries.data?.countries || [];
  return (
    <div className="form-grid">
      {field(
        "nationality",
        countryOptions,
        countries.isFetching,
        countries.isError,
        () => void countries.refetch(),
      )}
      {field(
        "residence",
        countryOptions,
        countries.isFetching,
        countries.isError,
        () => void countries.refetch(),
      )}
      {field(
        "region",
        regions.data?.regions.filter((item) => item.country_id === countryId) ||
          [],
        regions.isFetching,
        regions.isError,
        () => void regions.refetch(),
        !countryId ? t("chooseResidenceFirst") : undefined,
      )}
      {field(
        "city",
        cities.data?.cities.filter(
          (item) =>
            item.country_id === countryId &&
            (countryOnly || item.region_id === regionId),
        ) || [],
        cities.isFetching,
        cities.isError,
        () => void cities.refetch(),
        !regionId && !countryOnly ? t("chooseRegionFirst") : undefined,
      )}
      {source === referenceDataApi && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => setSearchOpen(true)}
        >
          {t("searchJobLocations")}
        </Button>
      )}
      {searchOpen && (
        <Dialog
          open
          title={t("searchJobLocations")}
          onClose={() => setSearchOpen(false)}
        >
          <label>
            {t("searchJobLocations")}
            <input
              type="search"
              maxLength={100}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          {term.trim() &&
            (term.trim() !== search || matches.isFetching ? (
              <p>{t("working")}</p>
            ) : matches.isError ? (
              <Button type="button" onClick={() => void matches.refetch()}>
                {t("retry")}
              </Button>
            ) : matches.data?.length ? (
              <ul>
                {matches.data.map((row) => (
                  <li key={row.type + row.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange("residence", row.country_id);
                        onChange("region", row.region_id || "");
                        onChange("city", row.city_id || "");
                        setSearchOpen(false);
                        setTerm("");
                      }}
                    >
                      {row.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t("locationEmpty")}</p>
            ))}
        </Dialog>
      )}
    </div>
  );
}

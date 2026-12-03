import { useQuery } from "@tanstack/react-query";
import { Button, Select } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import {
  referenceDataApi,
  workerReferenceApi,
} from "../../../api/reference-data.api";
import { saudiBanks } from "./saudi-banks";

export function useSaudiBankChoices() {
  return useQuery({
    queryKey: ["worker-reference", "saudi-banks"],
    enabled: true,
    queryFn: async ({ signal }) => {
      const { countries } = await referenceDataApi.countries(
        signal,
        "Saudi Arabia",
      );
      const sa = countries.find((c) => c.iso2 === "SA");
      return sa ? workerReferenceApi.banks(sa.id, signal) : [];
    },
  });
}

export function BankNameSelect({
  value,
  onChange,
  error,
  choices,
  savedName,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  choices?: ReturnType<typeof useSaudiBankChoices>;
  savedName?: string;
}) {
  const { t, locale } = usePreferences();
  const rows = choices ? (choices.data ?? []) : saudiBanks;
  const options = rows.map((bank) => ({
    label: (locale === "ar" && bank.name_ar) || bank.name_en,
    value:
      value && (value === bank.name_ar || value === bank.name_en)
        ? value
        : bank.name_en,
  }));
  return (
    <>
      <Select
        required
        searchable
        label={t("bankName")}
        value={value}
        disabled={!!choices && (choices.isPending || choices.isError)}
        onValueChange={onChange}
        error={error}
      >
        <option value="">
          {choices?.isPending
            ? t("working")
            : !options.length
              ? t("locationEmpty")
              : t("select")}
        </option>
        {value &&
          (!choices || value === savedName || choices.isPending) &&
          !options.some((o) => o.value === value) && (
            <option value={value}>{value}</option>
          )}
        {options.map((option, i) => (
          <option key={i} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      {choices?.isError && (
        <p role="alert">
          {t("locationLoadError")}{" "}
          <Button type="button" onClick={() => void choices.refetch()}>
            {t("retry")}
          </Button>
        </p>
      )}
    </>
  );
}

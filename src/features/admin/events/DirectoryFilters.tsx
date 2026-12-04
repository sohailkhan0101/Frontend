import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { referenceDataApi } from "../../../api/reference-data.api";
import { Select } from "../../../components/ui/Select";
import { useFormsText, useName } from "../forms/fields";
import { request } from "../../../api/client";
import { z } from "zod";
import {
  filterFields,
  live,
  option,
  type Option,
  type DirectoryFilters as Filters,
} from "./data";
import { previewStore, sampleCategories } from "./preview";

type Key = (typeof filterFields)[number];
const labels: Record<Key, [string, string]> = {
  role_id: ["Occupational role", "الدور المهني"],
  category_id: ["Category", "الفئة"],
  industry_id: ["Industry", "القطاع"],
  event_id: ["Event", "الفعالية"],
  region_id: ["Region", "المنطقة"],
  city_id: ["City", "المدينة"],
  experience_level_id: ["Experience level", "مستوى الخبرة"],
};
async function choices(field: Key, preview: boolean): Promise<Option[]> {
  const store = preview ? previewStore : live;
  if (field === "region_id" || field === "city_id") {
    if (preview)
      return field === "region_id"
        ? previewStore.choices(field, "sa")
        : (
            await Promise.all(
              (await previewStore.choices("region_id", "sa")).map((r) =>
                previewStore.choices("city_id", r.id),
              ),
            )
          ).flat();
    const { countries } = await referenceDataApi.countries(
      undefined,
      "Saudi Arabia",
    );
    const country = countries.find((c) => c.iso2 === "SA");
    if (!country) return [];
    return field === "region_id"
      ? (await referenceDataApi.regions(country.id)).regions
      : (await referenceDataApi.cities(country.id)).cities;
  }
  if (field === "category_id")
    return preview
      ? sampleCategories
      : (
          await request(
            { url: "/taxonomy/categories" },
            z.object({ categories: option.array() }),
            "access",
          )
        ).categories;
  return store.choices(
    field === "role_id"
      ? "taxonomy_role_id"
      : field === "industry_id"
        ? "taxonomy_industry_id"
        : field,
  );
}
function Filter({
  field,
  preview,
  selected,
  change,
}: {
  field: Key;
  preview: boolean;
  selected: string[];
  change: (values: string[]) => void;
}) {
  const t = useFormsText(),
    name = useName();
  const rows = useQuery({
    queryKey: ["posting-filter", field, preview],
    queryFn: () => choices(field, preview),
  });
  return (
    <div>
      <Select
        searchable
        label={t(...labels[field])}
        value=""
        onValueChange={(id) => {
          if (id && !selected.includes(id)) change([...selected, id]);
        }}
      >
        <option value="">{t("All", "الكل")}</option>
        {rows.data?.map((o) => (
          <option key={o.id} value={o.id} disabled={selected.includes(o.id)}>
            {name(o)}
          </option>
        ))}
      </Select>
      {selected.map((id) => (
        <button
          type="button"
          className="posting-link"
          key={id}
          onClick={() => change(selected.filter((v) => v !== id))}
        >
          {name(rows.data?.find((o) => o.id === id) ?? {}) ||
            t(...labels[field])}{" "}
          ×
        </button>
      ))}
      {rows.isError && (
        <button onClick={() => void rows.refetch()}>
          {t("Retry", "إعادة المحاولة")}
        </button>
      )}
    </div>
  );
}
export function DirectoryFilterMenu({
  event,
  parent,
  preview,
  filters,
  status,
  change,
}: {
  event: boolean;
  parent: boolean;
  preview: boolean;
  filters: Filters;
  status: string;
  change: (key: string, v: string[]) => void;
}) {
  const [open, setOpen] = useState(false),
    t = useFormsText();
  return (
    <div>
      <button
        className="posting-link"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t("Filters", "تصفية")}
      </button>
      {open && (
        <div className="forms-grid">
          <Select
            label={t("Publication status", "حالة النشر")}
            value={status}
            onValueChange={(v) => change("status", v ? [v] : [])}
          >
            <option value="">{t("All statuses", "كل الحالات")}</option>
            {[
              ["draft", "Draft", "مسودة"],
              ...(!event ? [["scheduled", "Scheduled", "مجدولة"]] : []),
              ["published", "Published", "منشور"],
              ["cancelled", "Cancelled", "ملغى"],
              ["archived", "Archived", "مؤرشف"],
            ].map(([v, en, ar]) => (
              <option key={v} value={v}>
                {t(en, ar)}
              </option>
            ))}
          </Select>
          {!event && (
            <>
              <Select
                label={t("Applications", "التقديم")}
                value={filters.applications_open ?? ""}
                onValueChange={(v) => change("applications_open", v ? [v] : [])}
              >
                <option value="">{t("All", "الكل")}</option>
                <option value="true">{t("Open", "مفتوح")}</option>
                <option value="false">{t("Not open", "غير مفتوح")}</option>
              </Select>
              {filterFields
                .filter((k) => !(parent && k === "event_id"))
                .map((k) => (
                  <Filter
                    key={k}
                    field={k}
                    preview={preview}
                    selected={filters[k] ?? []}
                    change={(v) => change(k, v)}
                  />
                ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

import type { referenceDataApi } from "../../api/reference-data.api";

const saudiArabia = {
  id: "preview-sa",
  name_en: "Saudi Arabia",
  name_ar: "المملكة العربية السعودية",
  iso2: "SA",
  iso3: "SAU",
  nationality_name_en: "Saudi",
  nationality_name_ar: "سعودي",
  dial_code: "+966",
  is_active: true,
  sort_order: 1,
};

const regions = [
  { id: "preview-riyadh", code: "01", name_en: "Riyadh", name_ar: "الرياض" },
  { id: "preview-makkah", code: "02", name_en: "Makkah", name_ar: "مكة المكرمة" },
].map((region, index) => ({
  ...region,
  country_id: saudiArabia.id,
  is_active: true,
  sort_order: index + 1,
}));

const cities = [
  { id: "preview-city-riyadh", region_id: "preview-riyadh", name_en: "Riyadh", name_ar: "الرياض" },
  { id: "preview-city-jeddah", region_id: "preview-makkah", name_en: "Jeddah", name_ar: "جدة" },
].map((city, index) => ({
  ...city,
  country_id: saudiArabia.id,
  code: city.id,
  is_active: true,
  sort_order: index + 1,
}));

export const previewLocations: typeof referenceDataApi = {
  countries: async () => ({ countries: [saudiArabia] }),
  regions: async (countryId) => ({
    regions: regions.filter((region) => region.country_id === countryId),
  }),
  cities: async (countryId, regionId) => ({
    cities: cities.filter((city) => city.country_id === countryId && city.region_id === regionId),
  }),
};

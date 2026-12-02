import { afterEach, expect, it } from "vitest";
import { AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { http } from "./client";
import { referenceDataApi } from "./reference-data.api";
import { session } from "../stores/session";

const originalAdapter = http.defaults.adapter;
afterEach(() => {
  http.defaults.adapter = originalAdapter;
  session.clear();
});
const countryId = "a0af8f41-c6c3-4b28-b357-a1c0bd54c317";
const regionId = "fca4aeb3-2fe0-4111-bc48-dcb03af4890c";
function reply(config: InternalAxiosRequestConfig, data: unknown) {
  return {
    config,
    data,
    status: 200,
    statusText: "OK",
    headers: new AxiosHeaders(),
  };
}

it("loads public lookup envelopes with the exact parent filters and no auth or body", async () => {
  session.set("registration", "test-registration-token", 600);
  const calls: InternalAxiosRequestConfig[] = [];
  http.defaults.adapter = async (config) => {
    calls.push(config);
    const key = config.url!.split("/").pop()!;
    return reply(config, { [key]: [] });
  };
  expect(await referenceDataApi.countries()).toEqual({ countries: [] });
  expect(await referenceDataApi.regions(countryId, undefined, "Riy")).toEqual({
    regions: [],
  });
  expect(
    await referenceDataApi.cities(countryId, regionId, undefined, "Makk"),
  ).toEqual({
    cities: [],
  });
  expect(calls.map(({ url, params }) => ({ url, params }))).toEqual([
    { url: "/reference-data/countries", params: undefined },
    {
      url: "/reference-data/regions",
      params: { country_id: countryId, search: "Riy" },
    },
    {
      url: "/reference-data/cities",
      params: { country_id: countryId, region_id: regionId, search: "Makk" },
    },
  ]);
  for (const config of calls) {
    expect(config.method).toBe("get");
    expect(config.data).toBeUndefined();
    expect(config.headers.has("Authorization")).toBe(false);
  }
});

it("rejects malformed location IDs instead of exposing unusable selections", async () => {
  http.defaults.adapter = async (config) =>
    reply(config, {
      regions: [
        {
          id: "fixture-region",
          country_id: countryId,
          code: "R",
          name_en: "Region",
          name_ar: null,
          is_active: true,
          sort_order: 0,
        },
      ],
    });
  await expect(referenceDataApi.regions(countryId)).rejects.toMatchObject({
    code: "invalid_response",
  });
});

it("accepts a city with nullable Arabic name and region as the backend permits", async () => {
  const city = {
    id: "e817ac52-6354-4f2b-9d51-410590f19ea7",
    country_id: countryId,
    region_id: null,
    code: "C",
    name_en: "City",
    name_ar: null,
    is_active: true,
    sort_order: 0,
  };
  http.defaults.adapter = async (config) => reply(config, { cities: [city] });
  expect(await referenceDataApi.cities(countryId, regionId)).toEqual({
    cities: [city],
  });
});

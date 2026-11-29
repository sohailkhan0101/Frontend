import { z } from "zod";
import { request } from "../../../api/client";

export const masterResources = [
  "languages",
  "education-levels",
  "experience-levels",
  "banks",
  "currencies",
  "identity-document-types",
  "document-types",
] as const;
export type MasterResource = (typeof masterResources)[number];
export type MasterRecord = Record<string, unknown> & {
  id?: string;
  row_version: number;
  is_active?: boolean;
  is_deleted?: boolean;
};
const rows = z.array(z.record(z.string(), z.unknown()));
const one = z.record(z.string(), z.unknown());
export const masterDataApi = {
  list(resource: MasterResource, params: Record<string, unknown>) {
    return request({ url: `/reference-data/management/${resource}`, params }, rows, "access");
  },
  inspect(resource: MasterResource, id: string) {
    return request({ url: `/reference-data/management/${resource}/${encodeURIComponent(id)}` }, one, "access");
  },
  create(resource: MasterResource, data: Record<string, unknown>) {
    return request({ url: `/reference-data/${resource}`, method: "POST", data }, one, "access", false);
  },
  update(resource: MasterResource, id: string, data: Record<string, unknown>) {
    return request({ url: `/reference-data/${resource}/${encodeURIComponent(id)}`, method: "PATCH", data }, one, "access", false);
  },
  remove(resource: MasterResource, id: string, rowVersion: number) {
    return request({ url: `/reference-data/${resource}/${encodeURIComponent(id)}`, method: "DELETE", params: { row_version: rowVersion } }, z.unknown(), "access", false);
  },
  formats() {
    return request({ url: "/reference-data/document-formats" }, z.array(z.object({ label: z.string(), mime_type: z.string() })), "access");
  },
  countries() {
    return request({ url: "/reference-data/countries" }, z.object({ countries: z.array(z.record(z.string(), z.unknown())) }), "access");
  },
};

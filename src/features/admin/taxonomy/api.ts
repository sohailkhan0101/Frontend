import { z } from "zod";
import { request } from "../../../api/client";
import { createFields, type Collection, type Store } from "./catalogue";

const scalar = z.union([z.string(), z.boolean(), z.number(), z.null()]);
const entry = z.object({ id: z.string() }).catchall(scalar);
const versioned = entry.extend({ row_version: z.number() });
const path = (c: Collection, role?: string) =>
  role ? `roles/${encodeURIComponent(role)}/${c}` : c;
const base = "/taxonomy/";
export const taxonomyApi: Store = {
  async list(c, params, role) {
    const config = { url: base + path(c, role), params };
    if (c === "roles" && !role) {
      const result = await request(
        config,
        z.object({
          items: entry.array(),
          pagination: z.object({
            total_pages: z.number(),
            total_items: z.number(),
          }),
        }),
        "access",
      );
      return {
        rows: result.items,
        pages: result.pagination.total_pages,
        total: result.pagination.total_items,
      };
    }
    const key = c.replaceAll("-", "_");
    const rows =
      role || c === "industries" || c === "credentials"
        ? await request(config, entry.array(), "access")
        : (
            await request(config, z.record(z.string(), entry.array()), "access")
          )[key];
    if (!rows) throw new Error("Invalid taxonomy response");
    return { rows, pages: 1, total: rows.length };
  },
  one: (c, id, role) =>
    request(
      {
        url:
          base + "management/" + path(c, role) + "/" + encodeURIComponent(id),
      },
      versioned,
      "access",
    ),
  // Role detail also contains nested association lists. Their editing endpoints return the link identities.
  detail: (id) =>
    request(
      { url: base + "roles/" + encodeURIComponent(id) },
      z
        .object({
          id: z.string(),
          aliases: entry.array(),
          skills: entry.array(),
          tags: entry.array(),
          event_types: entry.array(),
          engagement_types: entry.array(),
        })
        .catchall(scalar)
        .transform(
          ({
            aliases,
            skills,
            tags,
            event_types,
            engagement_types,
            ...record
          }) => ({
            record,
            links: {
              aliases,
              skills,
              tags,
              "event-types": event_types,
              "engagement-types": engagement_types,
            },
          }),
        ),
      "access",
    ),
  async save(c, fields, id, role) {
    return request(
      {
        url: base + path(c, role) + (id ? "/" + encodeURIComponent(id) : ""),
        method: id ? "PATCH" : "POST",
        data: !id && !role ? createFields(c, fields) : fields,
      },
      versioned,
      "access",
      false,
    );
  },
  async remove(c, row, role) {
    await request(
      {
        url: base + path(c, role) + "/" + encodeURIComponent(row.id),
        method: "DELETE",
        params: { row_version: row.row_version },
      },
      z.unknown(),
      "access",
      false,
    );
  },
};

import {
  field,
  referenceFields,
  type Row,
  type Store,
  type Fields,
  type Detail,
} from "./catalogue";

export const roleGroups = [
  "skills",
  "event-types",
  "engagement-types",
  "tags",
  "aliases",
] as const;
export type Group = (typeof roleGroups)[number];
export type Links = Detail["links"];

export async function editableLinks(
  store: Store,
  role: string,
): Promise<Links> {
  return Object.fromEntries(
    await Promise.all(
      roleGroups.map(async (c) => [c, (await store.list(c, {}, role)).rows]),
    ),
  );
}
export function linkFields(c: Group, row: Row): Fields {
  if (c === "aliases")
    return {
      alias_term: field(row, "alias_term").trim(),
      locale: field(row, "locale"),
    };
  const key = referenceFields[c];
  return {
    [key]: field(row, key),
    ...(c === "skills" ? { is_core: !!row.is_core } : {}),
  };
}
export function validLinks(draft: Links) {
  return roleGroups.every((c) => {
    const seen = new Set<string>();
    return (draft[c] ?? []).every((row) => {
      const data = linkFields(c, row);
      const value =
        c === "aliases"
          ? field(data, "alias_term")
          : field(data, referenceFields[c]);
      const key =
        c === "aliases" ? data.locale + "/" + value.toLowerCase() : value;
      if (!value || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
}
export function linkBaseline(links: Links) {
  return new Map(
    roleGroups.map((c) => [
      c,
      new Map((links[c] ?? []).map((row) => [row.id, row])),
    ]),
  );
}

// Checkpoint each acknowledged mutation so a retry sends only outstanding changes.
export async function saveLinks(
  store: Store,
  role: string,
  draft: Links,
  baseline: ReturnType<typeof linkBaseline>,
) {
  for (const c of roleGroups) {
    const savedRows = baseline.get(c)!;
    const rows = draft[c] ?? [];
    const kept = new Set(rows.map((row) => row.id));
    for (const [key, previous] of savedRows) {
      if (!kept.has(key)) {
        await store.remove(c, previous, role);
        savedRows.delete(key);
      }
    }
    for (const row of rows) {
      const previous = savedRows.get(row.id);
      const data = linkFields(c, row);
      if (previous) {
        const old = linkFields(c, previous);
        if (Object.entries(data).every(([k, v]) => old[k] === v)) continue;
        data.row_version = previous.row_version;
      }
      savedRows.set(row.id, await store.save(c, data, previous?.id, role));
    }
  }
}

import { ApiError, apiError } from "../../../api/client";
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
  const saved = new Map(
    roleGroups.map((c) => [
      c,
      new Map((links[c] ?? []).map((row) => [row.id, row])),
    ]),
  );
  return {
    saved,
    uncertain: undefined as
      | { group: Group; key: string; previous?: Row; intended?: Fields }
      | undefined,
  };
}

// Checkpoint each acknowledged mutation so a retry sends only outstanding changes.
export async function saveLinks(
  store: Store,
  role: string,
  draft: Links,
  baseline: ReturnType<typeof linkBaseline>,
) {
  const pending = baseline.uncertain;
  if (pending) {
    const { group, key, previous, intended } = pending;
    const { rows } = await store.list(group, {}, role);
    const matches = (row: Row) =>
      intended &&
      Object.entries(intended).every(
        ([k, v]) => linkFields(group, row)[k] === v,
      );
    const found = previous
      ? rows.find((r) => r.id === previous.id)
      : rows.find((row) =>
          group === "aliases"
            ? matches(row)
            : row[referenceFields[group]] ===
              intended?.[referenceFields[group]],
        );
    if (!previous && found && !matches(found)) throw new ApiError("stale", 409);
    const known = baseline.saved.get(group)!;
    if (found && matches(found)) known.set(key, found);
    if (!found && !intended) known.delete(key);
    baseline.uncertain = undefined;
  }
  for (const c of roleGroups) {
    const savedRows = baseline.saved.get(c)!;
    const rows = draft[c] ?? [];
    const kept = new Set(rows.map((row) => row.id));
    for (const [key, previous] of savedRows) {
      if (!kept.has(key)) {
        try {
          await store.remove(c, previous, role);
        } catch (error) {
          const { status } = apiError(error);
          if (!status || status >= 500)
            baseline.uncertain = { group: c, key, previous };
          throw error;
        }
        savedRows.delete(key);
      }
    }
    for (const row of rows) {
      const previous = savedRows.get(row.id);
      const data = linkFields(c, row);
      const changes = { ...data };
      if (previous) {
        const old = linkFields(c, previous);
        if (Object.entries(data).every(([k, v]) => old[k] === v)) continue;
        for (const key of Object.keys(changes))
          if (changes[key] === old[key]) delete changes[key];
        changes.row_version = previous.row_version;
      }
      try {
        savedRows.set(row.id, await store.save(c, changes, previous?.id, role));
      } catch (error) {
        const { status } = apiError(error);
        if (!status || status >= 500)
          baseline.uncertain = {
            group: c,
            key: row.id,
            previous,
            intended: data,
          };
        throw error;
      }
    }
  }
}

// Preview and live are separate document entries. Crossing between them reloads
// the document so sessions, query caches and API adapters cannot be shared.
export const guestPreview =
  typeof window !== "undefined" && /^\/preview(?:\/|$)/.test(window.location.pathname);

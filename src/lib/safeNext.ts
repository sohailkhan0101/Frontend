import { guestPreview } from "../app/guestPreview";
/**
 * Safe redirect path validator and helper for job applications and worker review notifications.
 * Restricts next paths to local job and review detail pages.
 * Prevents open redirects and malicious URL schemes.
 *
 * Notice on persistence:
 * Mirrors the safe destination in `sessionStorage` under `pending_next`
 * to preserve intent across page reloads during multi-step auth / OTP,
 * and clears it immediately upon consumption. No tokens or PII are stored.
 */

const SAFE_NEXT_REGEX = /^\/(?:jobs|reviews)\/[A-Za-z0-9-]+$/;
const publishingPath =
  /^\/admin\/events-jobs\?view=(?:jobs|events)&record=[a-zA-Z0-9-]+(?:&panel=(?:forms|history|changes|preview))?$/;
export const PENDING_NEXT_STORAGE_KEY = guestPreview
  ? "preview.pending_next"
  : "pending_next";

/**
 * Validates whether a given string is a safe return path for a job or worker review.
 */
export function isValidNext(path: string | null | undefined): boolean {
  if (!path || typeof path !== "string") return false;
  return (
    /^\/admin\/applications\?job=[A-Za-z0-9-]+&applicant=[A-Za-z0-9-]+&version=[1-9][0-9]*$/.test(
      path.trim(),
    ) ||
    /^\/(?:applications|invitations)(?:\/[A-Za-z0-9-]+)?$/.test(path.trim()) ||
    /^\/jobs\/[A-Za-z0-9-]+\/apply$/.test(path.trim()) ||
    /^\/assignments(?:\/[A-Za-z0-9-]+)?$/.test(path.trim()) ||
    /^\/(notifications|my-policies|policy-history|privacy-requests)$/.test(path.trim()) ||
    SAFE_NEXT_REGEX.test(path.trim()) ||
    /^\/admin\/policies\?tab=release&detail=[A-Za-z0-9-]+&version=[1-9][0-9]*&state=(draft|published)(?:&edition=[^&#]{1,700})?$/.test(path.trim()) ||
    publishingPath.test(path.trim())
  );
}

/**
 * Reads and validates `next` from URL search parameters or a raw query string.
 * If valid, mirrors to `sessionStorage` as `pending_next`.
 * If missing from searchParams, attempts to fall back to `sessionStorage`.
 */
export function getSafeNext(
  search: URLSearchParams | string | null | undefined,
): string | null {
  let paramValue: string | null = null;

  if (search instanceof URLSearchParams) {
    paramValue = search.get("next");
  } else if (typeof search === "string") {
    const params = new URLSearchParams(
      search.startsWith("?") ? search : `?${search}`,
    );
    paramValue = params.get("next");
  }

  if (isValidNext(paramValue)) {
    const valid = paramValue!.trim();
    try {
      sessionStorage.setItem(PENDING_NEXT_STORAGE_KEY, valid);
    } catch {
      /* Session storage may be unavailable */
    }
    return valid;
  }

  // Fallback to mirrored session storage
  try {
    const stored = sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY);
    if (isValidNext(stored)) {
      return stored!.trim();
    }
  } catch {
    /* ignore */
  }

  return null;
}

/**
 * Consumes the pending next path, clearing it from `sessionStorage`
 * and returning the validated path or null.
 */
export function consumePendingNext(): string | null {
  try {
    const stored = sessionStorage.getItem(PENDING_NEXT_STORAGE_KEY);
    sessionStorage.removeItem(PENDING_NEXT_STORAGE_KEY);
    if (isValidNext(stored)) {
      return stored!.trim();
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Explicitly clears the pending next entry from sessionStorage.
 */
export function clearPendingNext(): void {
  try {
    sessionStorage.removeItem(PENDING_NEXT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function consumeJobContinuation() {
  const next = getSafeNext("");
  return next && /^\/jobs\/[A-Za-z0-9-]+(?:\/apply)?$/.test(next)
    ? consumePendingNext()
    : null;
}

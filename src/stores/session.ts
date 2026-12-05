import { guestPreview } from "../app/guestPreview";
import { useSyncExternalStore } from "react";

type Session =
  | { kind: "anonymous" }
  | {
      kind: "registration" | "access";
      token: string;
      expiresAt: number;
    };
const key = "matloob.session";
function restore(): Session {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (
      value?.kind === "registration" &&
      typeof value.token === "string" &&
      value.token &&
      Number.isFinite(value.expiresAt) &&
      value.expiresAt > Date.now()
    )
      return value;
    sessionStorage.removeItem(key);
  } catch {
    /* Storage can be unavailable. */
  }
  return { kind: "anonymous" };
}
let current: Session = guestPreview ? { kind: "anonymous" } : restore();
let accountGeneration = 0;
const listeners = new Set<() => void>();
// Pending accounts have no refresh cookie until contact verification and exchange.
export const session = {
  get: () => current,
  generation: () => accountGeneration,
  set(
    kind: "registration" | "access",
    token: string,
    expiresIn: number,
    renewal = false,
  ) {
    if (guestPreview) return;
    if (!renewal) accountGeneration++;
    current = { kind, token, expiresAt: Date.now() + expiresIn * 1000 };
    try {
      if (!renewal) sessionStorage.removeItem("matloob.registration.contact");
      if (kind === "registration")
        sessionStorage.setItem(key, JSON.stringify(current));
      else sessionStorage.removeItem(key);
    } catch {
      /* memory fallback */
    }
    listeners.forEach((listener) => listener());
  },
  clear() {
    if (guestPreview) return;
    accountGeneration++;
    current = { kind: "anonymous" };
    try {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem("matloob.registration.contact");
    } catch {
      /* memory fallback */
    }
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
export const useSession = () =>
  useSyncExternalStore(session.subscribe, session.get, session.get);

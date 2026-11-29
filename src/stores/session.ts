import { useSyncExternalStore } from "react";

type Session =
  | { kind: "anonymous" }
  | {
      kind: "registration" | "access";
      token: string;
      expiresAt: number;
    };
let current: Session = { kind: "anonymous" };
const listeners = new Set<() => void>();
// Tokens never leave memory. No persistence, URL parameters or diagnostic logging.
export const session = {
  get: () => current,
  set(kind: "registration" | "access", token: string, expiresIn: number) {
    current = { kind, token, expiresAt: Date.now() + expiresIn * 1000 };
    listeners.forEach((listener) => listener());
  },
  clear() {
    current = { kind: "anonymous" };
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

import { createContext, useContext, useMemo } from "react";
import { session } from "../../stores/session";

export const DraftOwner = createContext("");
const steps = [
  "personal",
  "work",
  "payment",
  "review",
  "questionnaire",
] as const;
let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("matloob-onboarding-drafts", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("drafts").createIndex("expires", "expires");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const expired = db
        .transaction("drafts", "readwrite")
        .objectStore("drafts")
        .index("expires")
        .openCursor(IDBKeyRange.upperBound(Date.now()));
      expired.onsuccess = () => {
        const row = expired.result;
        if (row) {
          row.delete();
          row.continue();
        }
      };
      resolve(db);
    };
  }));
}
async function access<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("drafts", mode);
    const request = operation(tx.objectStore("drafts"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
let activeOwner = "";
let expiresAt = 0;
try {
  activeOwner = sessionStorage.getItem("matloob.draftOwner") ?? "";
} catch {
  /* storage unavailable */
}
export function activateDraftOwner(owner: string, expiry: string) {
  activeOwner = owner;
  expiresAt = Date.parse(expiry);
  try {
    sessionStorage.setItem("matloob.draftOwner", owner);
  } catch {
    /* storage unavailable */
  }
}
session.subscribe(() => {
  if (session.get().kind === "anonymous" && activeOwner) {
    const owner = activeOwner;
    activeOwner = "";
    try {
      sessionStorage.removeItem("matloob.draftOwner");
    } catch {
      /* storage unavailable */
    }
    void access("readwrite", (s) =>
      s.delete(IDBKeyRange.bound([owner], [owner, []])),
    ).catch(() => {});
    for (const step of steps)
      void access("readwrite", (s) => s.delete(owner + ":" + step)).catch(
        () => {},
      );
  }
});
export function useStepDraft<T>(step: (typeof steps)[number]) {
  const owner = useContext(DraftOwner);
  return useMemo(() => {
    const key = (part?: string) =>
      part ? [owner, step, part] : owner + ":" + step;
    return {
      async read(part?: string): Promise<T | undefined> {
        if (!owner) return;
        const row = await access("readonly", (s) => s.get(key(part))).catch(
          () => undefined,
        );
        return row?.expires > Date.now() ? row.value : undefined;
      },
      write(value: T, part?: string) {
        if (owner && activeOwner === owner)
          void access("readwrite", (s) =>
            s.put({ value, expires: expiresAt }, key(part)),
          ).catch(() => {});
      },
      clear(part?: string) {
        return access("readwrite", (s) => s.delete(key(part))).catch(() => {});
      },
    };
  }, [owner, step]);
}

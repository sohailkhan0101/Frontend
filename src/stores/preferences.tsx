import { guestPreview } from "../app/guestPreview";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { session, useSession } from "./session";
import { authApi } from "../api/auth.api";
import { messages, type Locale, type MessageKey } from "../i18n/messages";
type Theme = "light";
export function readPreference(key: string) {
  try {
    return (guestPreview ? sessionStorage.getItem("preview." + key) : null) ?? sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    sessionStorage.setItem(guestPreview ? "preview." + key : key, value);
  } catch {
    /* Preference persistence is optional. */
  }
}
const PreferencesContext = createContext<{
  locale: Locale;
  setLocale: (value: Locale) => void;
  theme: Theme;
  setTheme: (value: Theme) => void;
  t: (key: MessageKey) => string;
} | null>(null);
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, updateLocale] = useState<Locale>(() => {
    try {
      const search = window.location.search;
      if (search.includes("lang=ar") || search.includes("locale=ar"))
        return "ar";
      if (search.includes("lang=en") || search.includes("locale=en"))
        return "en";
    } catch {
      /* ignore */
    }
    return readPreference("preferred_locale") === "en" ? "en" : "ar";
  });
  const [syncFailed, setSyncFailed] = useState(false);
  const { kind } = useSession();
  const generation = session.generation();
  const revision = useRef(0);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    if (guestPreview) return;
    let active = true;
    const initial = revision.current;
    setSyncFailed(false);
    void authApi
      .preferredLocale()
      .then(({ preferred_locale }) => {
        if (!active || revision.current !== initial) return;
        updateLocale(preferred_locale);
        // Only an explicit visitor choice dismisses the first-visit chooser.
        if (kind !== "anonymous" || readPreference("preferred_locale"))
          write("preferred_locale", preferred_locale);
      })
      .catch(() => {
        /* Keep the browser preference when offline. */
      });
    return () => {
      active = false;
    };
  }, [kind, generation]);
  function selectLocale(value: Locale) {
    const selection = ++revision.current;
    updateLocale(value);
    write("preferred_locale", value);
    if (guestPreview) return;
    writes.current = writes.current.then(async () => {
      if (
        selection !== revision.current ||
        session.generation() !== generation ||
        session.get().kind !== kind
      )
        return;
      try {
        await authApi.setPreferredLocale(value);
        if (selection === revision.current) setSyncFailed(false);
      } catch {
        if (
          selection === revision.current &&
          session.generation() === generation &&
          session.get().kind === kind
        )
          setSyncFailed(true);
      }
    });
  }
  const [theme] = useState<Theme>("light");
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    try {
      localStorage.removeItem("matloob-theme");
    } catch {
      /* ignore */
    }
  }, []);
  return (
    <PreferencesContext.Provider
      value={{
        locale,
        theme,
        setLocale: selectLocale,
        setTheme: () => {},
        t: (key) => messages[key][locale === "ar" ? 1 : 0],
      }}
    >
      {syncFailed && (
        <p role="alert">
          {locale === "ar"
            ? "تعذر حفظ اللغة في حسابك."
            : "Could not save the language to your account."}{" "}
          <button onClick={() => selectLocale(locale)}>
            {messages.retry[locale === "ar" ? 1 : 0]}
          </button>
        </p>
      )}
      {children}
    </PreferencesContext.Provider>
  );
}
export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("Preferences provider missing");
  return context;
}

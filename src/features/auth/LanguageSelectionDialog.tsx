import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { usePreferences } from "../../stores/preferences";
import "./language-dialog.css";

type Locale = "ar" | "en";
export interface LanguageSelectionDialogProps {
  isOpen: boolean;
  onClose?: () => void;
  onContinue?: (chosenLocale: Locale) => void;
}

const options = [
  { value: "ar", name: "العربية", translation: "Arabic" },
  { value: "en", name: "English", translation: "الإنجليزية" },
] as const;

export function LanguageSelectionDialog({
  isOpen,
  ...actions
}: LanguageSelectionDialogProps) {
  return isOpen ? <LanguageChooser {...actions} /> : null;
}

function LanguageChooser({
  onClose,
  onContinue,
}: Omit<LanguageSelectionDialogProps, "isOpen">) {
  const { locale, setLocale, t } = usePreferences();
  const [selected, select] = useState(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const arabic = locale === "ar";
  const Arrow = selected === "ar" ? ArrowLeft : ArrowRight;

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="locale-dialog"
      aria-labelledby="locale-heading"
      dir={arabic ? "rtl" : "ltr"}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <form
        className="locale-panel"
        onSubmit={(event) => {
          event.preventDefault();
          setLocale(selected);
          if (onContinue) onContinue(selected);
          else onClose?.();
        }}
      >
        <header className="locale-header">
          <img src="/brand/logo-mark.png" alt="" width="38" height="44" />
          {onClose && (
            <button
              type="button"
              className="locale-close"
              onClick={onClose}
              aria-label={arabic ? "إغلاق" : "Close"}
            >
              <X size={18} />
            </button>
          )}
          <h2 id="locale-heading" lang={locale}>
            {arabic ? "اختر لغتك" : "Choose your language"}
          </h2>
          <p lang={arabic ? "en" : "ar"}>
            {arabic ? "Choose your language" : "اختر لغتك"}
          </p>
        </header>
        <div className="locale-body">
          <fieldset aria-labelledby="locale-heading">
            {options.map(({ value, name, translation }) => (
              <label className="locale-option" key={value}>
                <input
                  type="radio"
                  name="preferred-locale"
                  value={value}
                  checked={selected === value}
                  autoFocus={locale === value}
                  onChange={() => select(value)}
                />
                <span className="locale-option-name">
                  <strong lang={value}>{name}</strong>
                  <span lang={value === "ar" ? "en" : "ar"}>{translation}</span>
                </span>
                <span className="locale-indicator" aria-hidden="true">
                  {selected === value && <Check size={14} />}
                </span>
              </label>
            ))}
          </fieldset>
          <button
            type="submit"
            className="locale-confirm"
            dir={selected === "ar" ? "rtl" : "ltr"}
            lang={selected}
          >
            {selected === "ar" ? "متابعة" : "Continue"} <Arrow size={18} />
          </button>
          <p className="locale-note">{t("langTopBarNotice")}</p>
          <details className="locale-help">
            <summary>{t("registrationHelpBtn")}</summary>
            <p>{t("publicHelpDesc")}</p>
          </details>
        </div>
      </form>
    </dialog>
  );
}

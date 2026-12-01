import { useState, useRef, useEffect, type KeyboardEvent } from "react";
import { ArrowRight, Globe, Check, HelpCircle, X } from "lucide-react";
import { usePreferences } from "../../stores/preferences";

export interface LanguageSelectionDialogProps {
  isOpen: boolean;
  onClose?: () => void;
  onContinue?: (chosenLocale: "en" | "ar") => void;
}

export function LanguageSelectionDialog({
  isOpen,
  onClose,
  onContinue,
}: LanguageSelectionDialogProps) {
  const { locale, setLocale, t } = usePreferences();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Lock body scroll and autofocus heading when dialog is open
  useEffect(() => {
    if (isOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const timer = setTimeout(() => {
        headingRef.current?.focus();
      }, 50);

      return () => {
        document.body.style.overflow = prevOverflow;
        clearTimeout(timer);
      };
    }
  }, [isOpen]);

  // Handle escape key to dismiss
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (helpOpen) {
          setHelpOpen(false);
        } else if (onClose) {
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, helpOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectLanguage = (newLocale: "en" | "ar") => {
    // Immediately apply so user experiences live RTL/LTR & language flip
    setLocale(newLocale);
  };

  const handleRadioKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      handleSelectLanguage("en");
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      handleSelectLanguage("ar");
    }
  };

  const handleContinue = () => {
    setLocale(locale);
    if (onContinue) {
      onContinue(locale);
    } else if (onClose) {
      onClose();
    }
  };

  return (
    <div
      className="language-popup-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="language-popup-heading"
      onClick={() => onClose?.()}
    >
      <div
        className="language-popup-card"
        dir={locale === "ar" ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        {onClose && (
          <button
            type="button"
            className="language-popup-close-btn"
            onClick={onClose}
            aria-label={locale === "ar" ? "إغلاق" : "Close"}
          >
            <X size={18} />
          </button>
        )}

        {/* 1. 64px Raised Globe Badge */}
        <div className="language-globe-badge" aria-hidden="true">
          <Globe size={30} className="language-globe-icon" />
        </div>

        {/* 2. Bilingual Heading Group */}
        <div className="language-heading-group">
          <h2
            id="language-popup-heading"
            ref={headingRef}
            tabIndex={-1}
            className="language-main-heading"
            lang={locale === "ar" ? "ar" : "en"}
          >
            {locale === "ar" ? "اختر لغتك" : "Choose your language"}
          </h2>
          <span
            className="language-sub-heading"
            lang={locale === "ar" ? "en" : "ar"}
          >
            {locale === "ar" ? "Choose your language" : "اختر لغتك"}
          </span>
        </div>

        {/* 3. Subtitle */}
        <p className="language-subtitle">
          {t("langSubtitle") || "You can change this any time."}
        </p>

        {/* 4. Language Choices: English & Arabic in a Radio Group */}
        <div
          className="language-radiogroup"
          role="radiogroup"
          aria-label="Language options"
          onKeyDown={handleRadioKeyDown}
        >
          {/* English Card */}
          <div
            role="radio"
            tabIndex={0}
            aria-checked={locale === "en"}
            className={`lang-card lang-card-en ${locale === "en" ? "selected" : ""}`}
            onClick={() => handleSelectLanguage("en")}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                handleSelectLanguage("en");
              }
            }}
          >
            <div className="lang-card-check" aria-hidden="true">
              {locale === "en" && <Check size={13} strokeWidth={3} />}
            </div>
            <span
              className="lang-card-symbol lang-card-symbol-en"
              aria-hidden="true"
            >
              Aa
            </span>
            <span className="lang-card-label">English</span>
          </div>

          {/* Arabic Card */}
          <div
            role="radio"
            tabIndex={0}
            aria-checked={locale === "ar"}
            className={`lang-card lang-card-ar ${locale === "ar" ? "selected" : ""}`}
            onClick={() => handleSelectLanguage("ar")}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                handleSelectLanguage("ar");
              }
            }}
          >
            <div className="lang-card-check" aria-hidden="true">
              {locale === "ar" && <Check size={13} strokeWidth={3} />}
            </div>
            <span
              className="lang-card-symbol lang-card-symbol-ar"
              lang="ar"
              dir="rtl"
              aria-hidden="true"
            >
              أب
            </span>
            <span className="lang-card-label" lang="ar">
              العربية
            </span>
          </div>
        </div>

        {/* 5. Primary Continue Button */}
        <button
          type="button"
          className="language-continue-btn"
          onClick={handleContinue}
        >
          <span>
            {locale === "ar" ? "متابعة · Continue" : "Continue · متابعة"}
          </span>
          <ArrowRight className="directional-arrow" size={19} />
        </button>

        {/* 6. Footer Note */}
        <p className="language-footer-note">
          {t("langTopBarNotice") ||
            "You can switch language from the top bar whenever you like."}
        </p>

        {/* Optional Help Trigger */}
        <button
          type="button"
          className="language-popup-help-link"
          onClick={() => setHelpOpen(true)}
        >
          <HelpCircle size={14} />
          <span>{t("registrationHelpBtn") || "Registration help"}</span>
        </button>
      </div>

      {/* Help Dialog Modal */}
      {helpOpen && (
        <div
          className="language-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-help-title"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="language-modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="language-modal-header">
              <h3 id="popup-help-title" className="language-modal-title">
                {t("registrationHelpBtn") || "Registration help"}
              </h3>
              <button
                type="button"
                className="language-modal-close"
                onClick={() => setHelpOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <p className="language-modal-body">
              {t("publicHelpDesc") ||
                "Need assistance? You can browse jobs freely, choose your preferred language anytime, and get matched with premier events across Saudi Arabia."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}


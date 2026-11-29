import { useId, type ReactNode } from "react";
import { Select } from "../../../components/ui/Select";
import { usePreferences } from "../../../stores/preferences";
import type { Scope } from "./model";

export function useFormsText() {
  const { locale } = usePreferences();
  return (en: string, ar: string) => (locale === "ar" ? ar : en);
}
export function useName() {
  const t = useFormsText();
  return (row: {
    name_en?: string | null;
    name_ar?: string | null;
    title_en?: string | null;
    title_ar?: string | null;
  }) =>
    t(
      row.name_en || row.title_en || row.name_ar || row.title_ar || "",
      row.name_ar || row.title_ar || row.name_en || row.title_en || "",
    );
}
export function Dropdown<T extends string>({
  label,
  hint,
  value,
  onChange,
  items,
  empty,
  searchable,
  disabled,
}: {
  label: string;
  hint?: string;
  value: T | "";
  onChange: (value: T | "") => void;
  items: readonly { value: T; label: string; disabled?: boolean }[];
  empty?: string;
  searchable?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select
      label={label}
      hint={hint}
      value={value}
      onValueChange={(value) => onChange(value as T | "")}
      searchable={searchable}
      disabled={disabled}
    >
      {empty !== undefined && <option value="">{empty}</option>}
      {items.map((item) => (
        <option key={item.value} value={item.value} disabled={item.disabled}>
          {item.label}
        </option>
      ))}
    </Select>
  );
}
export function Text({
  label,
  hint,
  value,
  onChange,
  multiline,
  required,
  dir,
  type = "text",
  min,
  step,
}: {
  label: string;
  hint?: string;
  value: string | number;
  onChange?: (value: string) => void;
  multiline?: boolean;
  required?: boolean;
  dir?: "ltr" | "rtl";
  type?: string;
  min?: number;
  step?: string | number;
}) {
  const hintId = useId();
  const props = {
    value,
    dir,
    required,
    readOnly: !onChange,
    "aria-describedby": hint ? hintId : undefined,
  };
  return (
    <label className="forms-field">
      <span>{label}</span>
      {hint && (
        <span id={hintId} className="forms-answer-hint">
          {hint}
        </span>
      )}
      {multiline ? (
        <textarea
          {...props}
          rows={3}
          onChange={(event) => onChange?.(event.target.value)}
        />
      ) : (
        <input
          {...props}
          type={type}
          min={min}
          step={step}
          onChange={(event) => onChange?.(event.target.value)}
        />
      )}
    </label>
  );
}
export function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="forms-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
      />
      {label}
    </label>
  );
}
export function Bilingual({
  label,
  en,
  ar,
  onEn,
  onAr,
  multiline,
  required,
}: {
  label: [string, string];
  en: string | null | undefined;
  ar: string | null | undefined;
  onEn: (value: string) => void;
  onAr: (value: string) => void;
  multiline?: boolean;
  required?: boolean;
}) {
  const t = useFormsText();
  return (
    <div className="forms-grid">
      <Text
        label={t(label[0] + " in English", label[1] + " بالإنجليزية")}
        value={en ?? ""}
        onChange={onEn}
        dir="ltr"
        multiline={multiline}
        required={required}
      />
      <Text
        label={t(label[0] + " in Arabic", label[1] + " بالعربية")}
        value={ar ?? ""}
        onChange={onAr}
        dir="rtl"
        multiline={multiline}
        required={required}
      />
    </div>
  );
}
export function scopeCompatible(category: Scope, question: Scope) {
  return category === "both" || question === "both" || category === question;
}
export function FormMessage({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <p
      className={error ? "forms-error" : "forms-message"}
      role={error ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { AlertCircle, Check, Eye, EyeOff, Info, X } from "lucide-react";
import { usePreferences } from "../../stores/preferences";
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
}) {
  return (
    <button
      type="button"
      className={`button button-${variant} ${className}`}
      {...props}
    />
  );
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "brand" | "success" | "warning";
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Input({
  label,
  hint,
  error,
  unit,
  trailingAction,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  unit?: string;
  trailingAction?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {props.required && (
          <span className="required-mark" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      <div className="input-wrap">
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-hint` : undefined}
          {...props}
        />
        {trailingAction}
        {unit && <span className="input-unit">{unit}</span>}
      </div>
      {(error || hint) && (
        <p id={`${id}-hint`} className={error ? "field-error" : "field-hint"}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
export function PasswordInput({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  const { t } = usePreferences();
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input
          id={id}
          {...props}
          type={visible ? "text" : "password"}
          dir="ltr"
          aria-invalid={!!error}
          aria-describedby={hint || error ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={t(visible ? "hidePassword" : "showPassword")}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {(hint || error) && (
        <p id={`${id}-hint`} className={error ? "field-error" : "field-hint"}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
export { Select } from "./Select";
export function Checkbox({
  label,
  indeterminate,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  indeterminate?: boolean;
}) {
  return (
    <label className="checkbox-label">
      <input
        type="checkbox"
        ref={(el) => {
          if (el) el.indeterminate = Boolean(indeterminate);
        }}
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}
export function RadioCards({
  label,
  value,
  options,
  onChange,
  required = false,
}: {
  required?: boolean;
  label: string;
  value: string;
  options: {
    value: string;
    label: string;
    description?: string;
    icon?: ReactNode;
  }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <fieldset className="radio-group">
      <legend>
        {label}
        {required && (
          <span className="required-mark" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </legend>
      <div className="radio-options">
        {options.map((option) => (
          <label
            className={`radio-card ${value === option.value ? "selected" : ""}`}
            key={option.value}
          >
            <input
              type="radio"
              required={required}
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.icon}
            <span>
              <strong>{option.label}</strong>
              {option.description && <small>{option.description}</small>}
            </span>
            <span className="radio-circle" aria-hidden="true">
              {value === option.value && <Check size={12} />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function Alert({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "error" | "success" | "warning";
}) {
  const Icon =
    tone === "success" ? Check : tone === "info" ? Info : AlertCircle;
  return (
    <div
      className={`alert alert-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon size={19} />
      <div>{children}</div>
    </div>
  );
}
export function EmptyState({
  icon,
  title,
  body,
  children,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{body}</p>
      {children}
    </div>
  );
}
export function Skeleton() {
  return (
    <div className="skeleton-block" aria-busy="true">
      <div className="skeleton skeleton-title" />
      <div className="skeleton" />
      <div className="skeleton" />
      <div className="skeleton skeleton-short" />
    </div>
  );
}
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = usePreferences();
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (!dismissible) event.preventDefault();
        else onClose();
      }}
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId}>{title}</h2>
        {actions}
        <Button
          variant="ghost"
          aria-label={t("close")}
          disabled={!dismissible}
          onClick={onClose}
        >
          <X size={20} />
        </Button>
      </div>
      {children}
    </dialog>
  );
}

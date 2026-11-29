import { useId, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { DayPicker, type Matcher } from "react-day-picker";
import { arSA, enUS } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { Input } from "../ui/primitives";
import { usePreferences } from "../../stores/preferences";
import { displayDate, toIsoDate } from "../../utils/date-format";
import { z } from "zod";

function parseDate(value?: string) {
  return value && z.iso.date().safeParse(value).success
    ? new Date(value + "T12:00:00")
    : undefined;
}

export function DateField({
  value,
  onChange,
  label,
  name,
  min,
  max,
  error,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  name?: string;
  min?: string;
  max?: string;
  error?: string;
  required?: boolean;
}) {
  const { locale } = usePreferences();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = parseDate(value);
  const first = parseDate(min),
    last = parseDate(max);
  const initialMonth = selected ?? last ?? first ?? new Date();
  const [month, setMonth] = useState(initialMonth);
  const [open, setOpen] = useState(false);
  const disabled: Matcher[] = [];
  if (first) disabled.push({ before: first });
  if (last) disabled.push({ after: last });

  useLayoutEffect(() => {
    if (!open) return;
    const field = root.current!.querySelector("input")!;
    const popup = panel.current!;
    if (
      window.innerHeight - field.getBoundingClientRect().bottom <
      Math.min(340, window.innerHeight / 2)
    ) {
      field.scrollIntoView({ block: "start", behavior: "instant" });
    }
    const place = () => {
      const rect = field.getBoundingClientRect();
      const left = locale === "ar" ? rect.right - popup.offsetWidth : rect.left;
      popup.style.left =
        Math.max(
          6,
          Math.min(
            left,
            document.documentElement.clientWidth - popup.offsetWidth - 6,
          ),
        ) + "px";
      popup.style.top = rect.bottom + 4 + "px";
      popup.style.maxHeight =
        Math.max(0, window.innerHeight - rect.bottom - 10) + "px";
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, locale]);

  // Keep the year menu manageable while allowing navigation beyond either end.
  const year = month.getFullYear();
  const startMonth = new Date(0);
  startMonth.setFullYear(Math.max(1, year - 100), 0, 1);
  return (
    <div className="date-field" ref={root}>
      <Input
        name={name}
        label={label}
        required={required}
        error={error}
        value={displayDate(value)}
        placeholder="DD-MM-YYYY"
        dir="ltr"
        maxLength={10}
        autoComplete="off"
        onChange={(e) => onChange(toIsoDate(e.target.value))}
        onClick={() => panel.current?.showPopover()}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            panel.current?.showPopover();
          }
        }}
        trailingAction={
          <button
            className="date-calendar-trigger"
            type="button"
            ref={trigger}
            aria-label={label}
            aria-expanded={open}
            aria-controls={id}
            popoverTarget={id}
          >
            <CalendarDays size={19} />
          </button>
        }
      />
      <div
        ref={panel}
        id={id}
        popover="auto"
        className="date-calendar"
        role="group"
        aria-label={label}
        onToggle={(e) => {
          const showing = e.newState === "open";
          if (showing) setMonth(initialMonth);
          setOpen(showing);
        }}
      >
        {open && (
          <DayPicker
            mode="single"
            captionLayout="dropdown"
            locale={locale === "ar" ? arSA : enUS}
            dir={locale === "ar" ? "rtl" : "ltr"}
            month={month}
            onMonthChange={setMonth}
            startMonth={startMonth}
            endMonth={new Date(Math.min(9999, year + 100), 11)}
            disabled={disabled}
            selected={selected}
            required
            onSelect={(day) => {
              const date = [
                day.getFullYear(),
                day.getMonth() + 1,
                day.getDate(),
              ]
                .map((part, i) => String(part).padStart(i === 0 ? 4 : 2, "0"))
                .join("-");
              onChange(date);
              panel.current?.hidePopover();
              trigger.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </div>
    </div>
  );
}

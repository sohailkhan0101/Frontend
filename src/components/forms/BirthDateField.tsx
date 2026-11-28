import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { arSA, enUS } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { Dialog, Input } from "../ui/primitives";
import { usePreferences } from "../../stores/preferences";
import { latestAdultBirthDate } from "../../utils/birth-date";

export function BirthDateField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const { locale, t } = usePreferences();
  const [open, setOpen] = useState(false);
  const max = latestAdultBirthDate();
  const lastDay = new Date(max + "T12:00:00");
  const selected =
    value && value <= max ? new Date(value + "T12:00:00") : undefined;
  return (
    <div className="birth-date-field">
      <Input
        name="birth"
        type="date"
        required
        label={t("birth")}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        error={error}
        trailingAction={
          <button
            type="button"
            className="birth-calendar-trigger"
            aria-label={t("chooseBirthDate")}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <CalendarDays size={19} />
          </button>
        }
      />
      <Dialog
        open={open}
        title={t("chooseBirthDate")}
        onClose={() => setOpen(false)}
      >
        {open && (
          <DayPicker
            mode="single"
            captionLayout="dropdown"
            reverseYears
            locale={locale === "ar" ? arSA : enUS}
            dir={locale === "ar" ? "rtl" : "ltr"}
            startMonth={
              new Date(Math.min(1900, selected?.getFullYear() ?? 1900), 0)
            }
            endMonth={lastDay}
            disabled={{ after: lastDay }}
            selected={selected}
            defaultMonth={selected ?? lastDay}
            required
            onSelect={(day) => {
              onChange(
                [day.getFullYear(), day.getMonth() + 1, day.getDate()]
                  .map((part, index) =>
                    String(part).padStart(index === 0 ? 4 : 2, "0"),
                  )
                  .join("-"),
              );
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

import { useState } from "react";
import { Button, Dialog } from "../../../components/ui/primitives";
import { displayDate } from "../../../utils/date-format";
import { Check, useFormsText } from "../forms/fields";
import {
  addDays,
  copyShiftDate,
  localDateTime,
  occupiedDays,
  type PlannedDate,
  type PlannedShift,
} from "./shiftPlan";

export function DuplicateShiftDialog({
  group,
  source,
  range,
  onCopy,
  onClose,
}: {
  group: PlannedShift;
  source: PlannedDate;
  range: [string, string];
  onCopy: (copies: PlannedDate[]) => void;
  onClose: () => void;
}) {
  const t = useFormsText();
  const [choose, setChoose] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [page, setPage] = useState(0);
  const [start, end] = range;
  const days = 1 + (Date.parse(end) - Date.parse(start)) / 86400000;
  const occupied = occupiedDays(group);
  const available =
    days - [...occupied].filter((d) => d >= start && d <= end).length;
  const copies = choose ? selected.size : available;
  const perPage = 28;
  function apply() {
    const dates = choose
      ? [...selected].sort()
      : Array.from({ length: days }, (_, i) => addDays(start, i));
    onCopy(
      dates
        .filter((day) => !occupied.has(day))
        .map((day) => copyShiftDate(day, source)),
    );
  }
  return (
    <Dialog
      open
      title={t("Duplicate shift", "تكرار الوردية")}
      onClose={onClose}
    >
      <div className="forms-stack shift-copy-dialog">
        <p>
          {t(group.name_en, group.name_ar ?? "") ||
            t("New shift", "وردية جديدة")}{" "}
          · {displayDate(localDateTime(source.starts_at).slice(0, 10))}
        </p>
        <fieldset className="forms-stack">
          <legend>
            {t(
              "Where should this shift repeat?",
              "في أي أيام تريد تكرار هذه الوردية؟",
            )}
          </legend>
          <label className="forms-check">
            <input
              type="radio"
              name="copy-dates"
              checked={!choose}
              onChange={() => setChoose(false)}
            />
            {t(
              "All remaining dates in this range",
              "كل الأيام الأخرى ضمن فترة التخطيط",
            )}
          </label>
          <label className="forms-check">
            <input
              type="radio"
              name="copy-dates"
              checked={choose}
              onChange={() => setChoose(true)}
            />
            {t("Let me choose the dates", "اختيار أيام محددة")}
          </label>
        </fieldset>
        <p>
          {t(
            "Days that already have this shift are skipped.",
            "يتم تخطي الأيام التي تحتوي بالفعل على هذه الوردية.",
          )}
        </p>
        {choose && (
          <div className="forms-stack">
            <div className="shift-copy-dates">
              {Array.from(
                { length: Math.min(perPage, days - page * perPage) },
                (_, i) => {
                  const day = addDays(start, page * perPage + i);
                  return (
                    <Check
                      key={day}
                      label={displayDate(day)}
                      checked={selected.has(day)}
                      disabled={occupied.has(day)}
                      onChange={(checked) =>
                        setSelected((previous) => {
                          const next = new Set(previous);
                          if (checked) next.add(day);
                          else next.delete(day);
                          return next;
                        })
                      }
                    />
                  );
                },
              )}
            </div>
            {days > perPage && (
              <div className="forms-inline">
                <Button
                  variant="secondary"
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  {t("Previous dates", "التواريخ السابقة")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={(page + 1) * perPage >= days}
                  onClick={() => setPage(page + 1)}
                >
                  {t("Next dates", "التواريخ التالية")}
                </Button>
              </div>
            )}
          </div>
        )}
        <p role="status">
          {t("Days to add", "عدد الأيام المراد إضافتها")}: {copies}
        </p>
        <div className="forms-inline">
          <Button disabled={!copies} onClick={apply}>
            {t("Add copies", "إضافة النسخ")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

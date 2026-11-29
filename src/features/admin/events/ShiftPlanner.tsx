import { useState } from "react";
import { DuplicateShiftDialog } from "./DuplicateShiftDialog";
import { DateField } from "../../../components/forms/DateField";
import { Button } from "../../../components/ui/primitives";
import { displayDate } from "../../../utils/date-format";
import { Bilingual, Dropdown, Text, useFormsText } from "../forms/fields";
import {
  addDays,
  invalidOccurrence,
  localDateTime,
  newDate,
  repeatOn,
  validDay,
  type PlannedShift,
  type PlannedDate,
} from "./shiftPlan";

type Props = {
  groups: PlannedShift[];
  change: (groups: PlannedShift[]) => void;
  range: [string, string];
  setRange: (range: [string, string]) => void;
};
export function ShiftPlanner({ groups, change, range, setRange }: Props) {
  const t = useFormsText(),
    [start, end] = range;
  const [offset, setOffset] = useState(0);
  const [duplicate, setDuplicate] = useState<{
    group: PlannedShift;
    source: PlannedDate;
  }>();
  const count =
    validDay(start) && validDay(end)
      ? Math.max(0, (Date.parse(end) - Date.parse(start)) / 86400000 + 1)
      : 0;
  const first = Math.min(offset, Math.max(0, Math.floor((count - 1) / 7) * 7));
  function update(g: PlannedShift, patch: Partial<PlannedShift>) {
    change(groups.map((s) => (s.key === g.key ? { ...s, ...patch } : s)));
  }
  function occurrence(
    g: PlannedShift,
    o: PlannedDate,
    patch: Partial<PlannedDate>,
  ) {
    update(g, {
      occurrences: g.occurrences.map((d) =>
        d.key === o.key ? { ...d, ...patch } : d,
      ),
    });
  }
  function remove(g: PlannedShift, o: PlannedDate) {
    if (o.id)
      occurrence(g, o, {
        status: o.status === "pending_cancel" ? "scheduled" : "pending_cancel",
      });
    else if (g.occurrences.length === 1 && !g.id)
      change(groups.filter((s) => s.key !== g.key));
    else
      update(g, { occurrences: g.occurrences.filter((d) => d.key !== o.key) });
  }
  const active = groups.flatMap((g) =>
    g.occurrences.filter((o) => o.status === "scheduled"),
  );
  const outside = active.some((o) => {
    const d = localDateTime(o.starts_at).slice(0, 10);
    return d < start || d > end;
  });
  return (
    <section className="forms-stack shift-planner">
      <h3>{t("Dated shift planner", "تخطيط الورديات المؤرخة")}</h3>
      <p>
        {t(
          "Choose a date range. Add as many shifts as needed on each day, or leave a day empty.",
          "اختر نطاق التواريخ، ثم أضف الورديات المطلوبة لكل يوم أو اتركه فارغًا.",
        )}
      </p>
      <div className="forms-grid">
        <DateField
          label={t("First planning date", "أول تاريخ للتخطيط")}
          value={start}
          onChange={(v) => {
            setOffset(0);
            setRange([v, end]);
          }}
        />
        <DateField
          label={t("Last planning date", "آخر تاريخ للتخطيط")}
          min={start}
          value={end}
          onChange={(v) => {
            setOffset(0);
            setRange([start, v]);
          }}
        />
      </div>
      {count > 0 && (
        <>
          {outside && (
            <p role="status">
              {t(
                "Some planned shifts fall outside this view. Expand the range to see them.",
                "بعض الورديات خارج النطاق المعروض. وسّع النطاق لعرضها.",
              )}
            </p>
          )}
          {Array.from({ length: Math.min(7, count - first) }, (_, i) =>
            addDays(start, first + i),
          ).map((day) => (
            <section
              className="forms-card forms-stack"
              key={day}
              aria-label={displayDate(day)}
            >
              <h4>{displayDate(day)}</h4>
              {groups.flatMap((g) =>
                g.occurrences
                  .filter((o) => localDateTime(o.starts_at).startsWith(day))
                  .map((o) => {
                    const begins = localDateTime(o.starts_at),
                      ends = localDateTime(o.ends_at);
                    const [endDay, endTime] = (
                      o.ends_at.endsWith("+03:00")
                        ? o.ends_at
                        : ends || o.ends_at
                    ).split("T");
                    return (
                      <fieldset className="forms-card forms-stack" key={o.key}>
                        <legend>
                          {t(g.name_en, g.name_ar ?? "") ||
                            t("New shift", "وردية جديدة")}
                        </legend>
                        {o.status === "scheduled" ? (
                          <>
                            <Bilingual
                              label={["Shift name", "اسم الوردية"]}
                              en={g.name_en}
                              ar={g.name_ar}
                              onEn={(v) => update(g, { name_en: v })}
                              onAr={(v) => update(g, { name_ar: v })}
                              required
                            />
                            <Bilingual
                              label={["Shift instructions", "تعليمات الوردية"]}
                              en={g.instructions_en}
                              ar={g.instructions_ar}
                              onEn={(v) => update(g, { instructions_en: v })}
                              onAr={(v) => update(g, { instructions_ar: v })}
                            />
                            {g.occurrences.length > 1 && (
                              <small>
                                {t(
                                  "The shift name and instructions apply to all its dates.",
                                  "اسم الوردية وتعليماتها ينطبقان على جميع تواريخها.",
                                )}
                              </small>
                            )}
                            <div className="forms-grid">
                              <Text
                                type="time"
                                required
                                label={t("Start time", "وقت البداية")}
                                value={begins.slice(11)}
                                onChange={(v) => {
                                  if (v)
                                    occurrence(g, o, {
                                      starts_at: day + "T" + v + ":00+03:00",
                                    });
                                }}
                              />
                              <DateField
                                required
                                label={t(
                                  "Shift end date",
                                  "تاريخ نهاية الوردية",
                                )}
                                min={day}
                                value={endDay}
                                onChange={(v) =>
                                  occurrence(g, o, {
                                    ends_at:
                                      v +
                                      "T" +
                                      (endTime?.slice(0, 5) || "16:00") +
                                      ":00+03:00",
                                  })
                                }
                              />
                              <Text
                                type="time"
                                required
                                label={t("End time", "وقت النهاية")}
                                value={ends.slice(11)}
                                onChange={(v) => {
                                  if (v)
                                    occurrence(g, o, {
                                      ends_at:
                                        (ends.slice(0, 10) || day) +
                                        "T" +
                                        v +
                                        ":00+03:00",
                                    });
                                }}
                              />
                              <Text
                                type="number"
                                min={0}
                                step={1}
                                label={t("Break minutes", "دقائق الاستراحة")}
                                value={o.break_minutes}
                                onChange={(v) =>
                                  occurrence(g, o, { break_minutes: Number(v) })
                                }
                              />
                              <Text
                                type="number"
                                required
                                min={1}
                                step={1}
                                label={t(
                                  "Workers needed",
                                  "عدد العاملين المطلوب",
                                )}
                                value={o.headcount_required || ""}
                                onChange={(v) =>
                                  occurrence(g, o, {
                                    headcount_required: Number(v),
                                  })
                                }
                              />
                            </div>
                          </>
                        ) : (
                          <p>
                            {o.status === "pending_cancel"
                              ? t(
                                  "Will be cancelled on save.",
                                  "سيتم الإلغاء عند الحفظ.",
                                )
                              : t("Cancelled", "ملغاة")}
                          </p>
                        )}
                        {o.status !== "cancelled" && (
                          <div className="forms-inline">
                            {o.status === "scheduled" && (
                              <Button
                                variant="secondary"
                                disabled={invalidOccurrence(o)}
                                onClick={() =>
                                  setDuplicate({ group: g, source: o })
                                }
                              >
                                {t("Duplicate shift", "تكرار الوردية")}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              onClick={() => remove(g, o)}
                            >
                              {o.status === "pending_cancel"
                                ? t("Undo cancellation", "تراجع عن الإلغاء")
                                : o.id
                                  ? t(
                                      "Cancel this occurrence",
                                      "إلغاء هذه الوردية المؤرخة",
                                    )
                                  : t("Remove from day", "إزالة من اليوم")}
                            </Button>
                          </div>
                        )}
                      </fieldset>
                    );
                  }),
              )}
              <div className="forms-inline">
                <Button
                  variant="secondary"
                  onClick={() =>
                    change([
                      ...groups,
                      {
                        key: crypto.randomUUID(),
                        name_en: "",
                        name_ar: "",
                        occurrences: [newDate(day)],
                      },
                    ])
                  }
                >
                  {t("Add shift", "إضافة وردية")}
                </Button>
                {groups.some((g) => g.name_en || g.name_ar) && (
                  <Dropdown
                    label={t("Reuse named shift", "إعادة استخدام وردية")}
                    empty={t("Choose a shift…", "اختر وردية…")}
                    value=""
                    items={groups
                      .filter((g) => g.name_en || g.name_ar)
                      .map((g) => ({
                        value: g.key,
                        label:
                          t(g.name_en, g.name_ar ?? "") ||
                          g.name_en ||
                          g.name_ar ||
                          "",
                      }))}
                    onChange={(key) => {
                      const g = groups.find((s) => s.key === key);
                      if (g)
                        update(g, {
                          occurrences: [...g.occurrences, repeatOn(day, g)],
                        });
                    }}
                  />
                )}
              </div>
            </section>
          ))}
          {count > 7 && (
            <div className="forms-inline">
              <Button
                variant="secondary"
                disabled={!first}
                onClick={() => setOffset(first - 7)}
              >
                {t("Previous dates", "التواريخ السابقة")}
              </Button>
              <Button
                variant="secondary"
                disabled={first + 7 >= count}
                onClick={() => setOffset(first + 7)}
              >
                {t("Next dates", "التواريخ التالية")}
              </Button>
            </div>
          )}
        </>
      )}
      {duplicate && (
        <DuplicateShiftDialog
          {...duplicate}
          range={range}
          onClose={() => setDuplicate(undefined)}
          onCopy={(copies) => {
            update(duplicate.group, {
              occurrences: [...duplicate.group.occurrences, ...copies],
            });
            setDuplicate(undefined);
          }}
        />
      )}
    </section>
  );
}

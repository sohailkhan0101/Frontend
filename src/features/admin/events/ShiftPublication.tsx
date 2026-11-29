import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DateField } from "../../../components/forms/DateField";
import { Button } from "../../../components/ui/primitives";
import { apiError } from "../../../api/client";
import { FormMessage, Text, useFormsText } from "../forms/fields";
import { draftFrom, live, type Entry } from "./data";
import { previewStore } from "./preview";
import { invalidSchedule, readShift, validDay } from "./shiftPlan";

export function ShiftPublication({
  job,
  preview,
  saved,
  reload,
}: {
  job: Entry;
  preview: boolean;
  saved: (row: Entry) => void;
  reload: () => void;
}) {
  const t = useFormsText(),
    store = preview ? previewStore : live;
  const [day, setDay] = useState(""),
    [time, setTime] = useState(""),
    [schedule, setSchedule] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const event = useQuery({
    queryKey: ["posting", "events", job.event?.id],
    enabled: !!job.event,
    queryFn: () => store.detail("events", job.event!.id),
  });
  const groups = job.shifts?.map(readShift) ?? [],
    data = draftFrom(job);
  const missing = [
    [
      event.data?.publication_status !== "published",
      t("A published event", "فعالية منشورة"),
    ],
    [
      !job.role || !job.region || !job.city,
      t("Role, region and city", "الدور والمنطقة والمدينة"),
    ],
    [
      ["title", "venue_name", "overview"].some(
        (k) =>
          !String(job[k + "_ar"] ?? "").trim() ||
          !String(job[k + "_en"] ?? "").trim(),
      ),
      t(
        "Title, overview and venue in both languages",
        "العنوان والنبذة والمكان باللغتين",
      ),
    ],
    [!data.experience_level_id, t("Experience level", "مستوى الخبرة")],
    [
      data.pay_amount == null || !data.currency_code || !data.pay_basis,
      t("Pay amount, currency and basis", "مبلغ الأجر والعملة وأساس الأجر"),
    ],
    [
      !(
        Date.parse(String(job.application_deadline_at)) >
        Date.parse(String(job.applications_open_at))
      ),
      t("A valid application window", "فترة تقديم صالحة"),
    ],
    [
      !groups.some((g) =>
        g.occurrences.some((o) => o.status === "scheduled"),
      ) || invalidSchedule(groups),
      t(
        "A dated shift with valid times and staffing",
        "وردية مؤرخة بأوقات وأعداد صالحة",
      ),
    ],
  ]
    .filter(([needed]) => needed)
    .map(([, label]) => String(label));
  async function publish() {
    const at = schedule ? day + "T" + time + ":00+03:00" : undefined;
    if (at && (!validDay(day) || !time || !(Date.parse(at) > Date.now()))) {
      setError(
        t("Choose a future publication time.", "اختر وقت نشر مستقبليًا."),
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      saved(await store.publishShiftJob(job, at));
      setSchedule(false);
    } catch (e) {
      const err = apiError(e);
      setError(
        err.safeMessage ||
          t(
            "Could not publish. Reload the job and review its details.",
            "تعذر النشر. أعد تحميل الوظيفة وراجع التفاصيل.",
          ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="forms-stack forms-card">
      <h2>{t("Publish opportunity", "نشر الفرصة")}</h2>
      {missing.length > 0 && (
        <div>
          <p>{t("Complete before publishing", "أكمل قبل النشر")}</p>
          <ul>
            {missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {schedule && (
        <div className="forms-grid">
          <DateField
            label={t("Publication date", "تاريخ النشر")}
            value={day}
            onChange={setDay}
          />
          <Text
            type="time"
            label={t("Publication time in Riyadh", "وقت النشر بتوقيت الرياض")}
            value={time}
            onChange={setTime}
          />
        </div>
      )}
      {error && (
        <FormMessage error>
          {error}{" "}
          <button
            type="button"
            onClick={() => {
              reload();
              void event.refetch();
              setError("");
            }}
          >
            {t("Reload", "إعادة التحميل")}
          </button>
        </FormMessage>
      )}
      <div className="forms-inline">
        <Button
          disabled={busy || !!missing.length}
          onClick={() => void publish()}
        >
          {schedule
            ? t("Confirm schedule", "تأكيد الجدولة")
            : t("Publish now", "نشر الآن")}
        </Button>
        <Button
          variant="secondary"
          disabled={busy || !!missing.length}
          onClick={() => setSchedule(!schedule)}
        >
          {schedule
            ? t("Cancel", "إلغاء")
            : t("Schedule publication", "جدولة النشر")}
        </Button>
      </div>
    </section>
  );
}

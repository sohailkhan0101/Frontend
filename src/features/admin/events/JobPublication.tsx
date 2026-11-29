import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DateField } from "../../../components/forms/DateField";
import { Button, Dialog, Input } from "../../../components/ui/primitives";
import { createPortal } from "react-dom";
import { FormMessage, useFormsText } from "../forms/fields";
import { live, type Payload } from "./data";
import { previewStore } from "./preview";
import { invalidSchedule, type PlannedShift, validDay } from "./shiftPlan";

export function JobPublication({
  data,
  groups,
  preview,
  disabled,
  beforeOpen,
  onPublish,
}: {
  data: Payload;
  groups: PlannedShift[];
  preview: boolean;
  disabled?: boolean;
  beforeOpen?: () => boolean;
  onPublish: (publishAt?: string) => void;
}) {
  const t = useFormsText();
  const [action, setAction] = useState<"publish" | "schedule">();
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const eventId = String(data.event_id || "");
  const event = useQuery({
    queryKey: ["posting", "events", eventId],
    enabled: !!action && !!eventId,
    queryFn: () => (preview ? previewStore : live).detail("events", eventId),
  });
  const dated = data.schedule_mode === "shift_based";
  const missing = [
    [
      event.data?.publication_status !== "published",
      t("A published event", "فعالية منشورة"),
    ],
    [
      !data.taxonomy_role_id || !data.region_id || !data.city_id,
      t("Role, region and city", "الدور والمنطقة والمدينة"),
    ],
    [
      ["title", "venue_name", "overview"].some(
        (k) =>
          !String(data[k + "_ar"] ?? "").trim() ||
          !String(data[k + "_en"] ?? "").trim(),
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
        Date.parse(String(data.application_deadline_at)) >
        Date.parse(String(data.applications_open_at))
      ),
      t("A valid application window", "فترة تقديم صالحة"),
    ],
    [
      dated &&
        (!groups.some((g) =>
          g.occurrences.some((o) => o.status === "scheduled"),
        ) ||
          invalidSchedule(groups)),
      t(
        "A dated shift with valid times and staffing",
        "وردية مؤرخة بأوقات وأعداد صالحة",
      ),
    ],
    [
      !dated &&
        (!(
          Date.parse(String(data.work_ends_at)) >
          Date.parse(String(data.work_starts_at))
        ) ||
          !(Number(data.headcount_required) >= 1)),
      t(
        "A work period with start and end times and a worker count",
        "فترة عمل مع وقت البداية والنهاية وعدد العاملين",
      ),
    ],
  ]
    .filter(([needed]) => needed)
    .map(([, label]) => String(label));
  function open(mode: "publish" | "schedule") {
    if (beforeOpen && !beforeOpen()) return;
    setError("");
    setAction(mode);
  }
  function confirm() {
    const at =
      action === "schedule" ? day + "T" + time + ":00+03:00" : undefined;
    if (at && (!validDay(day) || !time || !(Date.parse(at) > Date.now()))) {
      setError(
        t("Choose a future publication time.", "اختر وقت نشر مستقبليًا."),
      );
      return;
    }
    setAction(undefined);
    onPublish(at);
  }
  const publish = t("Publish", "نشر");
  const schedule = t("Schedule publication", "جدولة النشر");
  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => open("schedule")}
      >
        {schedule}
      </Button>
      <Button disabled={disabled} onClick={() => open("publish")}>
        {publish}
      </Button>
      {action &&
        createPortal(
          <Dialog
            open
            title={
              action === "schedule"
                ? schedule
                : t("Publish job now?", "نشر الوظيفة الآن؟")
            }
            onClose={() => setAction(undefined)}
          >
            <div className="forms-stack job-publication-dialog">
              {eventId && event.isPending ? (
                <p role="status">
                  {t("Checking the event…", "جارٍ التحقق من الفعالية…")}
                </p>
              ) : event.isError ? (
                <FormMessage error>
                  {t("Could not check the event.", "تعذر التحقق من الفعالية.")}{" "}
                  <button type="button" onClick={() => void event.refetch()}>
                    {t("Retry", "إعادة المحاولة")}
                  </button>
                </FormMessage>
              ) : missing.length > 0 ? (
                <div>
                  <p>{t("Complete before publishing", "أكمل قبل النشر")}</p>
                  <ul>
                    {missing.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                action === "publish" && (
                  <p>
                    {t(
                      "The job will be visible to workers immediately.",
                      "ستظهر الوظيفة للعاملين فورًا.",
                    )}
                  </p>
                )
              )}
              {action === "schedule" && (
                <div className="forms-grid">
                  <DateField
                    label={t("Publication date", "تاريخ النشر")}
                    value={day}
                    onChange={setDay}
                  />
                  <Input
                    type="time"
                    label={t(
                      "Publication time in Riyadh",
                      "وقت النشر بتوقيت الرياض",
                    )}
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              )}
              {error && <FormMessage error>{error}</FormMessage>}
              <div className="forms-inline">
                <Button
                  variant="secondary"
                  onClick={() => setAction(undefined)}
                >
                  {t("Cancel", "إلغاء")}
                </Button>
                <Button
                  disabled={!!missing.length || event.isError || !!disabled}
                  onClick={confirm}
                >
                  {action === "schedule"
                    ? t("Confirm schedule", "تأكيد الجدولة")
                    : t("Publish now", "نشر الآن")}
                </Button>
              </div>
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}

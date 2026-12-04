import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DateField } from "../../../components/forms/DateField";
import { Button, Dialog, Input } from "../../../components/ui/primitives";
import { createPortal } from "react-dom";
import { FormMessage, useFormsText } from "../forms/fields";
import { referenceDataApi } from "../../../api/reference-data.api";
import { validRelease, live, type Payload } from "./data";
import { previewStore } from "./preview";
import {
  invalidSchedule,
  localDateTime,
  type PlannedShift,
  validDay,
} from "./shiftPlan";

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
  onPublish: (publishAt?: string, reason?: string) => void;
}) {
  const t = useFormsText();
  const [action, setAction] = useState<"publish" | "schedule">();
  const [reason, setReason] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!action) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      60000 - (Date.now() % 60000),
    );
    const refresh = () => setNow(Date.now());
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [action, now]);
  // The time picker has minute precision. At 23:59 the first valid minute is tomorrow.
  const [firstDay, firstTime] = localDateTime(
    new Date(now + 60000).toISOString(),
  ).split("T");
  const dateInvalid = !validDay(day) || day < firstDay;
  const at = day + "T" + time + ":00+03:00";
  const timeInvalid =
    !time || !validRelease(data.application_deadline_at, at, now);

  const eventId = String(data.event_id || "");
  const event = useQuery({
    queryKey: ["posting", "events", eventId],
    enabled: !!action && !!eventId,
    queryFn: () => (preview ? previewStore : live).detail("events", eventId),
  });
  const country = useQuery({
    queryKey: ["posting-saudi-country"],
    enabled: !!action && !preview,
    queryFn: async () =>
      (
        await referenceDataApi.countries(undefined, "Saudi Arabia")
      ).countries.find((c) => c.iso2 === "SA")?.id ?? null,
  });
  const dated = data.schedule_mode === "shift_based";
  const missing = [
    [
      event.data?.publication_status !== "published",
      t("A published event", "فعالية منشورة"),
    ],
    [
      data.country_id !== (preview ? "sa" : country.data),
      t("A location in Saudi Arabia", "موقع داخل المملكة العربية السعودية"),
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
      Date.parse(String(data.application_deadline_at)) <= now,
      t(
        "An application deadline in the future",
        "موعد إغلاق التقديم في المستقبل",
      ),
    ],
    [
      [
        "responsibilities",
        "required_abilities",
        "preferred_candidate",
        "additional_requirements",
        "credential_requirements",
        "location_details",
      ].some(
        (key) =>
          !!String(data[key + "_en"] ?? "").trim() !==
          !!String(data[key + "_ar"] ?? "").trim(),
      ),
      t(
        "Both translations for optional descriptions",
        "الترجمتان للأوصاف الاختيارية",
      ),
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
    setNow(Date.now());
    setReason("");
    setAction(mode);
  }
  function confirm() {
    if (
      !validRelease(
        data.application_deadline_at,
        action === "schedule" ? at : undefined,
      ) ||
      (action === "schedule" && (dateInvalid || !time))
    ) {
      setNow(Date.now());
      return;
    }
    setAction(undefined);
    onPublish(action === "schedule" ? at : undefined, reason);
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
              {(eventId && event.isFetching) ||
              (!preview && country.isFetching) ? (
                <p role="status">
                  {t("Checking the event…", "جارٍ التحقق من الفعالية…")}
                </p>
              ) : event.isError || country.isError ? (
                <FormMessage error>
                  {t("Could not check the event.", "تعذر التحقق من الفعالية.")}{" "}
                  <button
                    type="button"
                    onClick={() => {
                      void event.refetch();
                      if (!preview) void country.refetch();
                    }}
                  >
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
                    min={firstDay}
                    error={
                      day.length >= 10 && dateInvalid
                        ? t(
                            "Choose an available publication date.",
                            "اختر تاريخ نشر متاحًا.",
                          )
                        : undefined
                    }
                    value={day}
                    onChange={setDay}
                  />
                  <Input
                    type="time"
                    label={t(
                      "Publication time in Riyadh",
                      "وقت النشر بتوقيت الرياض",
                    )}
                    min={day === firstDay ? firstTime : undefined}
                    disabled={dateInvalid}
                    error={
                      !dateInvalid && time && timeInvalid
                        ? t(
                            "Choose a future Riyadh time before the application deadline.",
                            "اختر وقتًا مستقبليًا بتوقيت الرياض قبل إغلاق التقديم.",
                          )
                        : undefined
                    }
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              )}
              <label className="forms-field">
                {t("Reason (optional)", "السبب (اختياري)")}
                <textarea
                  maxLength={4000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="forms-inline">
                <Button
                  variant="secondary"
                  onClick={() => setAction(undefined)}
                >
                  {t("Cancel", "إلغاء")}
                </Button>
                <Button
                  disabled={
                    !!missing.length ||
                    event.isFetching ||
                    country.isFetching ||
                    event.isError ||
                    country.isError ||
                    !!disabled ||
                    (action === "schedule" && (dateInvalid || timeInvalid))
                  }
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

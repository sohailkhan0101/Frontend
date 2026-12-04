import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Dropdown,
  FormMessage,
  Text,
  useFormsText,
  useName,
} from "../forms/fields";
import { live, type Payload } from "./data";
import { DateField } from "../../../components/forms/DateField";
import { Input } from "../../../components/ui/primitives";
import { useState } from "react";

export const termsLabels: Record<string, [string, string]> = {
  single_period: ["Single work period", "فترة عمل واحدة"],
  shift_based: ["Dated shifts", "ورديات مؤرخة"],
  per_hour: ["Per hour", "بالساعة"],
  per_shift: ["Per shift", "لكل وردية"],
  per_day: ["Per day", "باليوم"],
  per_week: ["Per week", "بالأسبوع"],
  per_month: ["Per month", "بالشهر"],
  per_assignment: ["Per assignment", "لكل تكليف"],
  Male: ["Male", "ذكر"],
  Female: ["Female", "أنثى"],
  automatic: ["Automatic", "تلقائي"],
  paused: ["Paused", "متوقف مؤقتاً"],
  closed: ["Closed", "مغلق"],
};
export function riyadhLocal(value: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(Date.parse(value) + 3 * 3600000).toISOString().slice(0, 16);
}
function LocalInstant({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  const t = useFormsText();
  const [initialDate, initialTime] = riyadhLocal(value).split("T");
  const [date, setDate] = useState(initialDate || ""),
    [time, setTime] = useState(initialTime || "");
  function update(d: string, h: string) {
    setDate(d);
    setTime(h);
    change(d && h ? d + "T" + h + ":00+03:00" : "");
  }
  return (
    <fieldset className="forms-card forms-grid">
      <legend>{label}</legend>
      <DateField
        label={t("Date", "التاريخ")}
        value={date}
        onChange={(d) => update(d, time)}
        required={!!time}
      />
      <Input
        label={t("Time", "الوقت")}
        type="time"
        value={time}
        required={!!date}
        onChange={(e) => update(date, e.target.value)}
      />
    </fieldset>
  );
}
const sampleCurrencies = [
  { code: "SAR", name_en: "Saudi riyal", name_ar: "ريال سعودي" },
  { code: "USD", name_en: "US dollar", name_ar: "دولار أمريكي" },
];
export function JobTerms({
  data,
  preview,
  set,
  children,
  experienceLevel,
  nationalities,
}: {
  data: Payload;
  preview: boolean;
  set: (key: string, value: Payload[string]) => void;
  children?: React.ReactNode;
  experienceLevel: React.ReactNode;
  nationalities: React.ReactNode;
}) {
  const t = useFormsText(),
    name = useName();
  const settings = useQuery({
    queryKey: ["job-authoring-options"],
    queryFn: live.settings,
    enabled: !preview,
  });
  const str = (k: string) => String(data[k] ?? "");
  const dropdown = (
    key: string,
    label: [string, string],
    codes: string[],
    fallback = "",
    clear = true,
  ) => {
    const items = codes.map((code) => ({
      value: code,
      label:
        name(settings.data?.options.find((o) => o.code === code) ?? {}) ||
        t(...termsLabels[code]),
    }));
    return (
      <Dropdown
        label={t(...label)}
        value={str(key) || fallback}
        empty={clear ? t("Select…", "اختر…") : undefined}
        items={items}
        onChange={(v) => set(key, v || null)}
      />
    );
  };
  const num = (key: string, label: [string, string], min = 0, step = 1) => (
    <Text
      type="number"
      label={t(...label)}
      min={min}
      step={step}
      value={str(key)}
      onChange={(v) => set(key, v === "" ? null : Number(v))}
    />
  );
  const check = (key: string, label: [string, string], fallback = false) => (
    <Check
      label={t(...label)}
      checked={Boolean(data[key] ?? fallback)}
      onChange={(v) => set(key, v)}
    />
  );
  const instant = (key: string, label: [string, string]) => (
    <LocalInstant
      label={t(...label)}
      value={str(key)}
      change={(v) => set(key, v || null)}
    />
  );
  return (
    <>
      {settings.isError && (
        <FormMessage error>
          {t("Could not load posting options.", "تعذر تحميل خيارات الوظيفة.")}{" "}
          <button type="button" onClick={() => void settings.refetch()}>
            {t("Retry", "إعادة المحاولة")}
          </button>
        </FormMessage>
      )}
      <section className="forms-card forms-stack">
        <h2>{t("Experience", "الخبرة")}</h2>
        <div className="forms-grid">
          {experienceLevel}
          {num("minimum_experience_years", [
            "Minimum years of experience",
            "الحد الأدنى لسنوات الخبرة",
          ])}
          {num("maximum_experience_years", [
            "Maximum years of experience",
            "الحد الأقصى لسنوات الخبرة",
          ])}
        </div>
      </section>
      <section className="forms-card forms-stack">
        <h2>
          {t(
            "Gender and nationality eligibility",
            "الأهلية حسب الجنس والجنسية",
          )}
        </h2>
        <div className="forms-stack">
          {dropdown(
            "gender_preference",
            ["Gender preference", "الجنس المفضل"],
            ["Male", "Female"],
          )}
        </div>
        {check("gender_is_strict", [
          "Gender criterion is mandatory",
          "شرط الجنس إلزامي",
        ])}
        {nationalities}
        {check("nationality_is_strict", [
          "Nationality criterion is mandatory",
          "شرط الجنسية إلزامي",
        ])}
      </section>
      <section className="forms-card forms-stack">
        <h2>{t("Advertised pay", "الأجر المعلن")}</h2>
        <div className="forms-grid">
          {num("pay_amount", ["Pay amount", "مبلغ الأجر"], 0, 0.01)}
          <Dropdown
            label={t("Currency", "العملة")}
            value={str("currency_code") || "SAR"}
            items={(preview
              ? sampleCurrencies
              : (settings.data?.currencies ?? [])
            ).map((o) => ({ value: o.code, label: o.code }))}
            onChange={(v) => set("currency_code", v)}
          />
          {dropdown(
            "pay_basis",
            ["Pay basis", "أساس الأجر"],
            Object.keys(termsLabels).filter((k) => k.startsWith("per_")),
          )}
        </div>
        {check("is_featured", ["Featured opportunity","فرصة مميزة"])}
        {check(
          "pay_is_visible",
          ["Show pay to workers", "عرض الأجر للعاملين"],
          true,
        )}
      </section>
      <section className="forms-card forms-stack">
        <h2>{t("Work schedule", "جدول العمل")}</h2>
        <p>
          {t(
            "All times are in Riyadh time (UTC+3).",
            "جميع الأوقات بتوقيت الرياض (+٣).",
          )}
        </p>
        {dropdown(
          "schedule_mode",
          ["Schedule mode", "نمط الجدول"],
          ["single_period", "shift_based"],
          "single_period",
          false,
        )}
        {data.schedule_mode === "shift_based" ? (
          children
        ) : (
          <>
            {num(
              "headcount_required",
              ["Workers needed", "عدد العاملين المطلوب"],
              1,
            )}
            <div className="forms-grid">
              {instant("work_starts_at", ["Work starts", "بداية العمل"])}
              {instant("work_ends_at", ["Work ends", "نهاية العمل"])}
            </div>
          </>
        )}
      </section>
      <section className="forms-card forms-stack">
        <h2>{t("Application window", "فترة التقديم")}</h2>
        <div className="forms-grid">
          {instant("applications_open_at", [
            "Applications open",
            "بدء التقديم",
          ])}
          {instant("application_deadline_at", [
            "Application deadline",
            "الموعد النهائي للتقديم",
          ])}
        </div>
      </section>
    </>
  );
}

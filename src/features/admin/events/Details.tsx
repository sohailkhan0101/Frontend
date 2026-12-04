import { useFormsText } from "../forms/fields";
import { displayDate } from "../../../utils/date-format";
import { draftFrom, type Entry } from "./data";
import { riyadhLocal, termsLabels } from "./JobTerms";

export function Details({
  row,
  event,
  status,
}: {
  row: Entry;
  event: boolean;
  status: string;
}) {
  const t = useFormsText(),
    data = draftFrom(row);
  const name = (value: { name_en?: string | null; name_ar?: string | null }) =>
    t(value.name_en ?? "", value.name_ar ?? "");
  type Fact = [string, string];
  const text = (key: string) => String(row[key] ?? "");
  const localized = (key: string, en: string, ar: string): Fact => [
    t(en, ar),
    t(text(key + "_en"), text(key + "_ar")),
  ];
  const word = (v: unknown) =>
    termsLabels[String(v)] ? t(...termsLabels[String(v)]) : "";
  const yn = (v: unknown) =>
    v === true ? t("Yes", "نعم") : v === false ? t("No", "لا") : "";
  const when = (v: unknown) => {
    const [d, h] = riyadhLocal(String(v ?? "")).split("T");
    return d ? displayDate(d) + " · " + h : "";
  };
  const section = (heading: string, facts: Fact[]) => (
    <section className="tax-detail posting-summary">
      <h2>{heading}</h2>
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              <bdi>{v || "—"}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
  return (
    <>
      {section(
        event
          ? t("Event details", "تفاصيل الفعالية")
          : t("Job details", "تفاصيل الوظيفة"),
        [
          localized(
            event ? "name" : "title",
            event ? "Event name" : "Job title",
            event ? "اسم الفعالية" : "عنوان الوظيفة",
          ),
          localized(
            event ? "description" : "overview",
            event ? "Description" : "Overview",
            event ? "الوصف" : "نبذة",
          ),
          [t("Status", "الحالة"), status],
          [t("Industry", "القطاع"), name(row.industry ?? {})],
          [t("Event type", "نوع الفعالية"), name(row.event_type ?? {})],
          ...(event
            ? ([
                [
                  t("Start date", "تاريخ البداية"),
                  displayDate(row.starts_on ?? ""),
                ],
                [
                  t("End date", "تاريخ النهاية"),
                  displayDate(row.ends_on ?? ""),
                ],
              ] as Fact[])
            : ([
                [t("Event", "الفعالية"), name(row.event ?? {})],
                [
                  t("Featured opportunity", "فرصة مميزة"),
                  yn(row.is_featured ?? false),
                ],
                [
                  t("Scheduled publication", "موعد النشر المجدول"),
                  when(row.publish_at),
                ],
                [t("Published at", "تاريخ النشر"), when(row.published_at)],
                [
                  t("Occupational hierarchy", "التسلسل المهني"),
                  [row.category, row.subcategory, row.role]
                    .map((x) => name(x ?? {}))
                    .filter(Boolean)
                    .join(" / "),
                ],
              ] as Fact[])),
        ],
      )}
      {section(t("Location", "الموقع"), [
        [t("Country", "الدولة"), name(row.country ?? {})],
        [t("Region", "المنطقة"), name(row.region ?? {})],
        [t("City", "المدينة"), name(row.city ?? {})],
        localized("venue_name", "Venue", "المكان"),
        ...(!event
          ? [localized("location_details", "Directions", "إرشادات الوصول")]
          : []),
        [t("Timezone", "المنطقة الزمنية"), text("timezone") || "Asia/Riyadh"],
      ])}
      {!event && (
        <>
          {section(t("Candidate requirements", "متطلبات المرشح"), [
            localized("responsibilities", "Responsibilities", "المسؤوليات"),
            localized(
              "required_abilities",
              "Required abilities",
              "القدرات المطلوبة",
            ),
            localized(
              "preferred_candidate",
              "Preferred candidate",
              "المرشح المفضل",
            ),
            localized(
              "additional_requirements",
              "Additional requirements",
              "متطلبات إضافية",
            ),
            localized("credential_requirements", "Credentials", "المؤهلات"),
            [t("Skills", "المهارات"), (row.skills ?? []).map(name).join(" · ")],
            [
              t("Experience level", "مستوى الخبرة"),
              name(row.experience_level ?? {}),
            ],
            [
              t("Minimum years", "الحد الأدنى للسنوات"),
              text("minimum_experience_years"),
            ],
            [
              t("Maximum years", "الحد الأقصى للسنوات"),
              text("maximum_experience_years"),
            ],
            [
              t("Gender preference", "الجنس المفضل"),
              word(row.gender_preference),
            ],
            [
              t("Mandatory gender criterion", "شرط الجنس إلزامي"),
              yn(row.gender_is_strict),
            ],
            [
              t("Nationalities", "الجنسيات"),
              (row.nationalities ?? []).map(name).join(" · "),
            ],
            [
              t("Mandatory nationality criterion", "شرط الجنسية إلزامي"),
              yn(row.nationality_is_strict),
            ],
          ])}
          {section(t("Pay and schedule", "الأجر والجدول"), [
            [
              t("Advertised pay", "الأجر المعلن"),
              [
                data.pay_amount,
                row.compensation?.currency.code || data.currency_code,
                word(data.pay_basis),
              ]
                .filter((v) => v != null && v !== "")
                .join(" · "),
            ],
            [
              t("Show pay to workers", "عرض الأجر للعاملين"),
              yn(data.pay_is_visible),
            ],
            [t("Schedule mode", "نمط الجدول"), word(row.schedule_mode)],
            ...(row.schedule_mode === "shift_based"
              ? []
              : ([
                  [t("Work starts", "بداية العمل"), when(row.work_starts_at)],
                  [t("Work ends", "نهاية العمل"), when(row.work_ends_at)],
                  [
                    t("Workers needed", "عدد العاملين المطلوب"),
                    text("headcount_required"),
                  ],
                ] as Fact[])),
          ])}
          {row.shifts?.map((shift) => (
            <section key={shift.id} className="posting-summary">
              <h3>{name(shift)}</h3>
              <p>
                {t(shift.instructions_en ?? "", shift.instructions_ar ?? "")}
              </p>
              {shift.occurrences.map((o) => (
                <p key={o.id}>
                  {when(o.starts_at)} – {when(o.ends_at)} ·{" "}
                  {t("Workers", "العاملون")} {o.headcount_required} ·{" "}
                  {t("Break (min)", "استراحة (دقيقة)")} {o.break_minutes} ·{" "}
                  {o.status === "cancelled"
                    ? t("Cancelled", "ملغاة")
                    : t("Scheduled", "مجدولة")}
                </p>
              ))}
            </section>
          ))}
          {section(t("Applications and publication", "التقديم والنشر"), [
            [
              t("Applications open", "بدء التقديم"),
              when(row.applications_open_at),
            ],
            [
              t("Application deadline", "نهاية التقديم"),
              when(row.application_deadline_at),
            ],
            [
              t("Intake control", "إدارة التقديم"),
              word(row.application_control),
            ],
            [
              t("Accepting applications", "يقبل الطلبات"),
              yn(row.applications_are_open),
            ],
            [t("Scheduled publication", "النشر المجدول"), when(row.publish_at)],
            [t("Published at", "وقت النشر"), when(row.published_at)],
          ])}
        </>
      )}
    </>
  );
}

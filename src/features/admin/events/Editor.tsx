import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Select } from "../../../components/ui/Select";
import { Button } from "../../../components/ui/primitives";
import { DateField } from "../../../components/forms/DateField";
import { apiError } from "../../../api/client";
import {
  Bilingual,
  Dropdown,
  FormMessage,
  useFormsText,
  useName,
} from "../forms/fields";
import {
  draftFrom,
  live,
  type Entry,
  type Kind,
  type Lookup,
  validRelease,
  type Payload,
  type Option,
} from "./data";
import { JobPublication } from "./JobPublication";
import { Details } from "./Details";
import { JobTerms } from "./JobTerms";
import { ShiftPlanner } from "./ShiftPlanner";
import {
  invalidSchedule,
  localDateTime,
  readShift,
  validDay,
  writePlan,
} from "./shiftPlan";
import { previewStore } from "./preview";

function Picker({
  field,
  label,
  value,
  parent,
  preview,
  change,
  many = false,
  savedOptions = [],
}: {
  field: Lookup;
  label: string;
  value: Payload[string] | undefined;
  parent?: string;
  preview: boolean;
  change: (value: string | string[]) => void;
  many?: boolean;
  savedOptions?: Option[];
}) {
  const t = useFormsText(),
    name = useName();
  const enabled = !["region_id", "city_id"].includes(field) || !!parent;
  const query = useQuery({
    queryKey: ["event-choices", field, parent],
    enabled,
    queryFn: () => (preview ? previewStore : live).choices(field, parent),
  });
  const items = query.data ?? [];
  if (query.isError)
    return (
      <FormMessage error>
        {label} · {t("Could not load choices.", "تعذر تحميل الخيارات.")}{" "}
        <button type="button" onClick={() => void query.refetch()}>
          {t("Retry", "إعادة المحاولة")}
        </button>
      </FormMessage>
    );
  if (many) {
    const ids = Array.isArray(value) ? value : [];
    const selectedIds = new Set(ids);
    const available = items.filter((item) => !selectedIds.has(item.id));
    const byId = new Map(
      [...savedOptions, ...items].map((item) => [item.id, item]),
    );
    const selected = ids.flatMap((id) => byId.get(id) ?? []);
    const skill = field === "skill_ids";
    return (
      <fieldset className="forms-card forms-stack posting-multiselect">
        <legend>{label}</legend>
        <Select
          searchable
          label={
            skill
              ? t("Add a skill", "إضافة مهارة")
              : t("Add a nationality", "إضافة جنسية")
          }
          searchPlaceholder={
            skill
              ? t("Type to search skills…", "اكتب للبحث عن المهارات…")
              : t("Type to search nationalities…", "اكتب للبحث عن الجنسيات…")
          }
          value=""
          disabled={query.isPending || !available.length}
          onValueChange={(id) => {
            if (id && !selectedIds.has(id)) change([...ids, id]);
          }}
        >
          <option value="" disabled>
            {query.isPending
              ? t("Loading…", "جارٍ التحميل…")
              : available.length
                ? t("Select…", "اختر…")
                : t("No more options", "لا توجد خيارات أخرى")}
          </option>
          {available.map((item) => (
            <option
              key={item.id}
              value={item.id}
              data-search={[item.name_en, item.name_ar].join(" ")}
            >
              {name(item)}
            </option>
          ))}
        </Select>
        {selected.length > 0 && (
          <ul className="posting-choices" aria-label={label}>
            {selected.map((item) => (
              <li className="posting-choice" key={item.id}>
                <span>{name(item)}</span>
                <button
                  type="button"
                  aria-label={t("Remove", "إزالة") + " " + name(item)}
                  onClick={() => change(ids.filter((id) => id !== item.id))}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
    );
  }
  return (
    <Dropdown
      label={label}
      empty={
        query.isFetching
          ? t("Loading…", "جارٍ التحميل…")
          : t("Select…", "اختر…")
      }
      disabled={!enabled || query.isPending}
      value={typeof value === "string" ? value : ""}
      onChange={change}
      items={items.map((item) => ({ value: item.id, label: name(item) }))}
    />
  );
}

export function DraftEditor({
  kind,
  entry: loadedEntry,rosterPath,staffedDates,
  parent,
  preview,
  onClose,
  onSave,
  onCreated,
  onReload,
  canPublish,
}: {
  kind: Kind;
  entry?: Entry; rosterPath?:string;staffedDates?:string[];
  parent?: Entry;
  preview: boolean;
  onClose: () => void;
  onSave: (row: Entry) => void;
  onCreated: (row: Entry) => void;
  onReload: () => void;
  canPublish: boolean;
}) {
  const t = useFormsText(),
    event = kind === "events";
  const [entry, setEntry] = useState(loadedEntry);
  const [groups, setGroups] = useState(
    () => loadedEntry?.shifts?.map(readShift) ?? [],
  );
  const [range, setRange] = useState<[string, string]>(() => {
    const days = groups
      .flatMap((g) =>
        g.occurrences.map((o) => localDateTime(o.starts_at).slice(0, 10)),
      )
      .sort();
    return [
      days[0] ?? parent?.starts_on ?? "",
      days.at(-1) ?? parent?.ends_on ?? "",
    ];
  });
  const store = preview ? previewStore : live;
  const initial: Payload = {
    ...(!entry && !event
      ? {
          timezone: "Asia/Riyadh",
          schedule_mode: "single_period",
          currency_code: "SAR",
          pay_is_visible: true,
        }
      : {}),
    ...draftFrom(entry),
  };
  if (!entry && parent) {
    initial.event_id = parent.id;
    for (const field of ["country", "region", "city", "event_type"] as const)
      initial[
        field === "event_type" ? "taxonomy_event_type_id" : field + "_id"
      ] = parent[field]?.id ?? null;
  }
  const [changes, setChanges] = useState<Payload>({});
  const data = { ...initial, ...changes };
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [conflict, setConflict] = useState(false);
  const [serverCopy, setServerCopy] = useState<Entry>();
  const str = (key: string) => String(data[key] ?? "");
  function set(key: string, value: Payload[string]) {
    setChanges((old) => ({
      ...old,
      [key]: value === "" ? null : value,
      ...(key === "schedule_mode" && value === "shift_based"
        ? { work_starts_at: null, work_ends_at: null, headcount_required: null }
        : {}),
      ...(key === "nationality_ids" && Array.isArray(value) && !value.length
        ? { nationality_is_strict: false }
        : {}),
      ...(key === "country_id"
        ? { region_id: null, city_id: null }
        : key === "region_id"
          ? { city_id: null }
          : {}),
    }));
  }
  const pair = (
    field: string,
    en: string,
    ar: string,
    multiline = false,
    required = false,
  ) => (
    <Bilingual
      key={field}
      label={[en, ar]}
      en={str(field + "_en")}
      ar={str(field + "_ar")}
      multiline={multiline}
      required={required}
      onEn={(v) => set(field + "_en", v)}
      onAr={(v) => set(field + "_ar", v)}
    />
  );
  const pick = (
    field: Lookup,
    en: string,
    ar: string,
    parentKey?: string,
    many = false,
  ) => (
    <Picker
      field={field}
      label={t(en, ar)}
      value={data[field]}
      parent={parentKey ? str(parentKey) : undefined}
      preview={preview}
      change={(v) => set(field, v)}
      many={many}
      savedOptions={
        field === "skill_ids"
          ? entry?.skills
          : field === "nationality_ids"
            ? entry?.nationalities
            : undefined
      }
    />
  );
  const form = useRef<HTMLFormElement>(null);
  const publishable =
    !event &&
    canPublish &&
    ["draft", "scheduled"].includes(entry?.publication_status ?? "draft");
  async function save(publication?: { at?: string; reason?: string }) {
    if (busy || conflict) return;
    if (
      !str("country_id") ||
      !str(event ? "taxonomy_industry_id" : "taxonomy_role_id")
    ) {
      setError(
        event
          ? t("Select a country and industry.", "اختر الدولة والقطاع.")
          : t(
              "Select a country and occupational role.",
              "اختر الدولة والدور المهني.",
            ),
      );
      return;
    }
    if (event && str("ends_on") && str("starts_on") > str("ends_on")) {
      setError(
        t(
          "End date must follow the start date.",
          "يجب أن تكون النهاية بعد البداية.",
        ),
      );
      return;
    }
    if (
      !event &&
      ((data.nationality_is_strict && !data.nationality_ids?.toString()) ||
        (data.gender_is_strict && !data.gender_preference))
    ) {
      setError(
        t(
          "Select a value for each mandatory criterion.",
          "اختر قيمة لكل شرط إلزامي.",
        ),
      );
      return;
    }
    if (
      !event &&
      ((str("minimum_experience_years") &&
        str("maximum_experience_years") &&
        Number(data.minimum_experience_years) >
          Number(data.maximum_experience_years)) ||
        [
          ["work_starts_at", "work_ends_at"],
          ["applications_open_at", "application_deadline_at"],
        ].some(
          ([a, b]) =>
            str(a) && str(b) && Date.parse(str(a)) >= Date.parse(str(b)),
        ))
    ) {
      setError(
        t(
          "Check the experience range and start and end times.",
          "راجع نطاق الخبرة وأوقات البداية والنهاية.",
        ),
      );
      return;
    }
    const dated = !event && data.schedule_mode === "shift_based";
    if (
      dated &&
      ((range.some(Boolean) &&
        (!range.every(validDay) || range[0] > range[1])) ||
        invalidSchedule(groups))
    ) {
      setError(
        t(
          "Check the planning dates and each shift’s bilingual name, start, end, break and worker count.",
          "راجع نطاق التواريخ واسم كل وردية باللغتين وأوقات البداية والنهاية والاستراحة وعدد العاملين.",
        ),
      );
      return;
    }
    let savedBeforePublication = false;
    setBusy(true);
    setError("");
    try {
      let row =
        entry && !Object.keys(changes).length
          ? entry
          : await store.save(kind, entry ? changes : data, entry);
      if (!entry) onCreated(row);
      setEntry(row);
      setChanges({});
      if (dated) {
        row = await writePlan(row, groups, store, (updated, plan) => {
          setEntry(updated);
          setGroups(plan);
        });
      }
      if (publication) {
        if (!validRelease(row.application_deadline_at, publication.at)) {
          setError(
            t(
              "Your edits were saved. Choose a new publication time.",
              "تم حفظ التعديلات. اختر وقت نشر جديدًا.",
            ),
          );
          return;
        }
        savedBeforePublication = true;
        row = await store.publishJob(row, publication.at, publication.reason);
      }
      onSave(row);
    } catch (e) {
      const err = apiError(e);
      const stale =
        err.status === 409 ||
        !err.status ||
        err.status >= 500 ||
        (e instanceof Error && e.message === "Sample draft changed");
      setConflict(stale);
      if (entry && (err.status === 409 || (preview && stale))) {
        try {
          setServerCopy(await store.detail(kind, entry.id));
        } catch {
          setServerCopy(undefined);
        }
      }
      setError(
        savedBeforePublication
          ? [
              t("Job edits were saved.", "تم حفظ تعديلات الوظيفة."),
              err.safeMessage ||
                t(
                  "Check the job’s publication status before retrying.",
                  "تحقق من حالة نشر الوظيفة قبل المحاولة مجددًا.",
                ),
            ].join(" ")
          : stale && !entry && !err.status
            ? t(
                "Check the directory for this title and event before creating another draft.",
                "تحقق من العنوان والفعالية في القائمة قبل إنشاء مسودة أخرى.",
              )
            : stale
              ? err.safeMessage ||
                t(
                  "This record changed. Review your edits before reloading the saved version.",
                  "تم تعديل السجل. راجع تعديلاتك قبل إعادة التحميل.",
                )
              : err.safeMessage ||
                t(
                  "Could not save. Your edits are still here.",
                  "تعذر الحفظ. تعديلاتك محفوظة هنا.",
                ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="forms-workspace forms-stack"
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <header className="forms-between">
        <h1>
          {event
            ? entry
              ? t("Edit event", "تحرير الفعالية")
              : t("Create event", "إنشاء فعالية")
            : entry
              ? t("Edit job", "تحرير الوظيفة")
              : t("Add job", "إضافة وظيفة")}
        </h1>
      </header>
      <fieldset disabled={busy} className="shift-editor-fields">
        <section className="forms-card forms-stack">
          {pair(
            event ? "name" : "title",
            event ? "Event name" : "Job title",
            event ? "اسم الفعالية" : "عنوان الوظيفة",
            false,
            event,
          )}
          <div className="forms-grid">
            {event
              ? pick("taxonomy_industry_id", "Industry", "القطاع")
              : pick("event_id", "Event", "الفعالية")}
            {pick("taxonomy_event_type_id", "Event type", "نوع الفعالية")}
            {!event &&
              pick("taxonomy_role_id", "Occupational role", "الدور المهني")}
          </div>
          {pair(
            event ? "description" : "overview",
            event ? "Description" : "Overview",
            event ? "الوصف" : "نبذة",
            true,
          )}
        </section>
        <section className="forms-card forms-stack">
          <h2>{t("Location", "الموقع")}</h2>
          <div className="forms-grid">
            {pick("country_id", "Country", "الدولة")}
            {pick("region_id", "Region", "المنطقة", "country_id")}
            {pick("city_id", "City", "المدينة", "region_id")}
          </div>
          {pair("venue_name", "Venue", "المكان")}
          {!event &&
            pair("location_details", "Directions", "إرشادات الوصول", true)}
        </section>
        {event ? (
          <section className="forms-grid forms-card">
            <DateField
              label={t("Start date", "تاريخ البدء")}
              value={str("starts_on")}
              onChange={(v) => set("starts_on", v)}
            />
            <DateField
              label={t("End date", "تاريخ الانتهاء")}
              min={str("starts_on")}
              value={str("ends_on")}
              onChange={(v) => set("ends_on", v)}
            />
          </section>
        ) : (
          <section className="forms-card forms-stack">
            <h2>{t("Candidate requirements", "متطلبات المرشح")}</h2>
            {pair("responsibilities", "Responsibilities", "المسؤوليات", true)}
            {pair(
              "required_abilities",
              "Required abilities",
              "القدرات المطلوبة",
              true,
            )}
            {pair(
              "preferred_candidate",
              "Preferred candidate",
              "المرشح المفضل",
              true,
            )}
            {pair(
              "credential_requirements",
              "Credential requirements",
              "المؤهلات المطلوبة",
              true,
            )}
            {pair(
              "additional_requirements",
              "Additional requirements",
              "المتطلبات الإضافية",
              true,
            )}
            <div className="forms-grid">
              {pick("skill_ids", "Skills", "المهارات", undefined, true)}
            </div>
          </section>
        )}
        {!event && (
          <JobTerms
            data={data}
            set={set}
            preview={preview}
            experienceLevel={pick(
              "experience_level_id",
              "Experience level",
              "مستوى الخبرة",
            )}
            nationalities={pick(
              "nationality_ids",
              "Applicable nationalities",
              "الجنسيات المناسبة",
              undefined,
              true,
            )}
          >
            <ShiftPlanner rosterPath={rosterPath} staffedDates={staffedDates}
              groups={groups}
              change={setGroups}
              range={range}
              setRange={setRange}
            />
          </JobTerms>
        )}
      </fieldset>
      {error && <FormMessage error>{error}</FormMessage>}
      <footer
        className={
          event ? "forms-inline" : "forms-inline posting-editor-actions"
        }
      >
        {event && (
          <Button type="submit" disabled={busy || conflict}>
            {t("Save", "حفظ")}
          </Button>
        )}
        <Button
          type="button"
          variant={event ? "secondary" : "ghost"}
          disabled={busy}
          onClick={onClose}
        >
          {t("Cancel", "إلغاء")}
        </Button>
        {!event && (
          <div className="forms-inline">
            <Button
              type="submit"
              variant={publishable ? "secondary" : "primary"}
              disabled={busy || conflict}
            >
              {t("Save", "حفظ")}
            </Button>
            {publishable && (
              <JobPublication
                data={data}
                groups={groups}
                preview={preview}
                disabled={busy || conflict}
                beforeOpen={() => form.current?.reportValidity() ?? false}
                onPublish={(at, reason) => void save({ at, reason })}
              />
            )}
          </div>
        )}
        {conflict && serverCopy && (
          <section className="forms-card forms-stack">
            <h2>{t("Latest saved version", "أحدث نسخة محفوظة")}</h2>
            <p>
              {t(
                "Compare these details with your edits above.",
                "قارن هذه التفاصيل بالتعديلات في الأعلى.",
              )}
            </p>
            <Details
              row={serverCopy}
              event={event}
              status={serverCopy.publication_status}
            />
            {!["cancelled", "archived"].includes(
              serverCopy.publication_status,
            ) &&
              serverCopy.row_version !== entry?.row_version && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    // Replace the shift plan only when it actually changed on the server.
                    if (
                      JSON.stringify(entry?.shifts) !==
                      JSON.stringify(serverCopy.shifts)
                    )
                      setGroups((serverCopy.shifts ?? []).map(readShift));
                    setEntry(serverCopy);
                    setServerCopy(undefined);
                    setConflict(false);
                    setError("");
                  }}
                >
                  {JSON.stringify(entry?.shifts) !==
                  JSON.stringify(serverCopy.shifts)
                    ? t(
                        "Keep field edits and load the saved shifts",
                        "الاحتفاظ بتعديلات الحقول وتحميل الورديات المحفوظة",
                      )
                    : t(
                        "Keep my edits for review",
                        "الاحتفاظ بتعديلاتي للمراجعة",
                      )}
                </Button>
              )}
          </section>
        )}
        {conflict && (
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              if (!loadedEntry && entry) {
                try {
                  onSave(await store.detail(kind, entry.id));
                } catch {
                  setError(
                    t(
                      "Could not reload the saved job.",
                      "تعذر تحميل الوظيفة المحفوظة.",
                    ),
                  );
                }
              } else if (loadedEntry) onReload();
              else onClose();
            }}
          >
            {t("Discard edits and reload", "تجاهل التعديلات وإعادة التحميل")}
          </Button>
        )}
      </footer>
    </form>
  );
}

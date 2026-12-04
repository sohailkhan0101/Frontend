import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, Select } from "../../components/ui/primitives";
import { skillsApi, type Education } from "../../api/skills.api";
import { documentsApi } from "../../api/documents.api";
import { referenceDataApi } from "../../api/reference-data.api";
import { apiError } from "../../api/client";
import { previewLocations } from "../../development/fixtures/locations";
import { previewEducation } from "./preview";
import { word } from "./data";
import type { EducationKey } from "./educationFields";

type Props = {
  recordId: string;
  field: EducationKey;
  instruction: string;
  ar: boolean;
  preview: boolean;
  close: () => void;
};

export function EducationCorrection(props: Props) {
  const { preview, field, recordId, ar, close } = props;
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["education-correction", preview, recordId, field, ar],
    queryFn: async () => {
      const { educations } = await (preview
        ? previewEducation.list()
        : skillsApi.educations());
      const row = educations.find((item) => item.id === recordId);
      const options: { id: string; label: string }[] = [];
      if (row && (field === "country_id" || field === "education_level_id")) {
        const rows =
          field === "country_id"
            ? (
                await (
                  preview ? previewLocations : referenceDataApi
                ).countries()
              ).countries
            : preview
              ? [previewEducation.level]
              : (await skillsApi.levels()).education_levels;
        for (const item of rows)
          options.push({
            id: item.id,
            label: (ar ? item.name_ar : item.name_en) || item.name_en,
          });
      }
      if (row && field === "certificate_document_id") {
        const docs = preview
          ? previewEducation.documents
          : (await documentsApi.list()).documents;
        for (const doc of docs)
          options.push({ id: doc.id, label: doc.original_filename });
      }
      return { row, options };
    },
  });
  return (
    <Dialog open title={word(field, ar)} onClose={close} dismissible={!busy}>
      {query.isError ? (
        <div role="alert">
          {ar
            ? "تعذر تحميل بيانات التعليم."
            : "Could not load education details."}{" "}
          <button onClick={() => void query.refetch()}>
            {ar ? "إعادة المحاولة" : "Retry"}
          </button>
        </div>
      ) : query.isPending ? (
        <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : query.data.row ? (
        <FieldEditor
          key={query.data.row.row_version}
          {...props}
          row={query.data.row}
          options={query.data.options}
          busy={busy}
          setBusy={setBusy}
          reload={() => void query.refetch()}
        />
      ) : (
        <p role="alert">
          {ar
            ? "لم يعد سجل التعليم المطلوب متاحًا."
            : "The requested education record is no longer available."}{" "}
          {props.instruction}{" "}
          <Link
            to={
              (preview ? "/preview/work" : "/onboarding/work") +
              "?return=review#education"
            }
          >
            {ar ? "عرض التعليم" : "Open education"}
          </Link>
        </p>
      )}
    </Dialog>
  );
}

function FieldEditor({
  row,
  field,
  options,
  ar,
  preview,
  instruction,
  close,
  reload,
  busy,
  setBusy,
}: Props & {
  row: Education;
  options: { id: string; label: string }[];
  busy: boolean;
  setBusy: (value: boolean) => void;
  reload: () => void;
}) {
  const [value, setValue] = useState(String(row[field] ?? ""));
  const [expiresOn, setExpiresOn] = useState("");
  const [file, setFile] = useState<File>();
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const uploaded = useRef<
    { file: File; expiresOn: string; id: string } | undefined
  >(undefined);
  const fieldset = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    fieldset.current
      ?.querySelector<HTMLElement>('input, [role="combobox"]')
      ?.focus();
  }, []);
  const select = [
    "education_level_id",
    "country_id",
    "certificate_document_id",
  ].includes(field);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  async function save() {
    if (busy || stale) return;
    setBusy(true);
    setError("");
    try {
      let next: string | number | null = value.trim() || null;
      if (field === "completion_year" && next !== null) next = Number(next);
      if (
        field === "certificate_document_id" &&
        file &&
        row.certificate_document_id
      ) {
        if (
          uploaded.current?.file !== file ||
          uploaded.current.expiresOn !== expiresOn
        ) {
          let id: string;
          if (preview) {
            id = crypto.randomUUID();
            previewEducation.documents.push({
              id,
              original_filename: file.name,
            });
          } else {
            const original = await documentsApi.get(
              row.certificate_document_id,
            );
            const document = await documentsApi.upload(
              original.document_type_id,
              file,
              expiresOn || undefined,
            );
            id = document.id;
          }
          uploaded.current = { file, expiresOn, id };
        }
        next = uploaded.current.id;
      }
      await (preview ? previewEducation.save : skillsApi.updateEducation)(row, {
        [field]: next,
      });
      close();
    } catch (e) {
      const problem = apiError(e);
      setStale(problem.status === 409);
      setError(
        problem.status === 409
          ? t(
              "This record changed. Reload the current values.",
              "تغيّر هذا السجل. أعد تحميل القيم الحالية.",
            )
          : problem.safeMessage ||
              t("Could not save the correction.", "تعذر حفظ التعديل."),
      );
    } finally {
      setBusy(false);
    }
  }
  const label = word(field, ar);
  return (
    <form
      className="review-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset
        className="education-correction-field"
        aria-describedby="education-instruction"
        ref={fieldset}
        disabled={busy || stale}
      >
        <legend>
          {row.institution_name || t("Education record", "سجل التعليم")}
        </legend>
        <p id="education-instruction">{instruction}</p>
        {select ? (
          <Select
            label={label}
            value={value}
            onValueChange={(v) => {
              setValue(v);
              setFile(undefined);
            }}
            disabled={!!file}
          >
            <option value="">{t("Choose…", "اختر…")}</option>
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        ) : (
          <label>
            {label}
            <input
              aria-describedby="education-instruction"
              type={field === "completion_year" ? "number" : "text"}
              min={1900}
              max={2200}
              maxLength={1000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}
        {field === "certificate_document_id" && row.certificate_document_id && (
          <label>
            {t("Upload a replacement certificate", "رفع شهادة بديلة")}
            <input
              aria-describedby="education-instruction"
              type="file"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
        )}
        {file && !preview && (
          <label>
            {t(
              "Certificate expiry date (if applicable)",
              "تاريخ انتهاء الشهادة (إن وجد)",
            )}
            <input
              type="date"
              value={expiresOn}
              onChange={(e) => setExpiresOn(e.target.value)}
            />
          </label>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {stale && (
        <button type="button" onClick={reload}>
          {t("Reload record", "إعادة تحميل السجل")}
        </button>
      )}
      <div className="review-tools">
        <button type="button" onClick={close} disabled={busy}>
          {t("Cancel", "إلغاء")}
        </button>
        <button
          disabled={
            busy ||
            stale ||
            (!file && value === String(row[field] ?? "")) ||
            (field === "education_level_id" && !value)
          }
        >
          {t("Save correction", "حفظ التعديل")}
        </button>
      </div>
    </form>
  );
}

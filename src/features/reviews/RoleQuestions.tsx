import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnswerField } from "../admin/forms/FormPreview";
import { evaluate } from "../admin/forms/rules";
import { questionnaires, type RoleResponse } from "./workerRole";
import { apiError } from "../../api/client";

export function RoleQuestions({
  response,
  role,
  ar,
  update,
  dirty,
  writing,
  disabled,
}: {
  response: RoleResponse;
  role: string;
  ar: boolean;
  update: (result: RoleResponse) => void;
  dirty: (active: boolean) => void;
  writing: (active: boolean) => void;
  disabled: boolean;
}) {
  const [edits, setEdits] = useState<RoleResponse["answers"]>({});
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const label = (en?: string | null, arabic?: string | null) =>
    (ar ? arabic || en : en || arabic) || "";
  const answers = { ...response.answers, ...edits };
  const { visible, feedback } = evaluate(response.blueprint, answers);
  const options = useQuery({
    queryKey: ["role-file-options", role],
    queryFn: questionnaires.options,
    enabled: visible.some((q) => q.question_type === "file"),
  });
  function edit(key: string, value: RoleResponse["answers"][string]) {
    setEdits({ ...edits, [key]: value });
    dirty(true);
  }
  async function save(attachment?: { key: string; file: File }) {
    if (busy || blocked) return;
    setBusy(true);
    writing(true);
    dirty(true);
    setError("");
    try {
      let current = response;
      if (Object.keys(edits).length) {
        const shown = new Set(visible.map((q) => q.question_key));
        current = await questionnaires.save(
          role,
          response,
          Object.fromEntries(
            Object.entries(edits).filter(([key]) => shown.has(key)),
          ),
        );
        update(current);
        setEdits({});
      }
      if (attachment)
        update(
          await questionnaires.upload(
            role,
            current,
            attachment.key,
            attachment.file,
          ),
        );
      dirty(false);
    } catch (e) {
      const status = apiError(e).status;
      if (!status || status >= 500 || status === 409) setBlocked(true);
      setError(
        apiError(e).safeMessage ||
          label(
            "Reopen the questionnaire to check what was saved.",
            "أعد فتح الاستبيان للتحقق مما تم حفظه.",
          ),
      );
    } finally {
      setBusy(false);
      writing(false);
    }
  }
  return (
    <fieldset disabled={disabled || busy || blocked} className="review-form">
      <legend>
        {label(response.blueprint.title_en, response.blueprint.title_ar)}
      </legend>
      {visible.map((q) => {
        const key = q.question_key;
        if (q.question_type !== "file")
          return (
            <AnswerField
              key={key}
              question={q}
              answer={answers[key]}
              label={label}
              ar={ar}
              onChange={(value) => edit(key, value)}
            />
          );
        return (
          <RoleFileField
            key={key}
            question={q}
            answers={answers}
            response={response}
            options={options}
            label={label}
            edit={edit}
            upload={(file) => void save({ key, file })}
            setError={setError}
          />
        );
      })}
      {feedback.map((f) => (
        <p key={f.group}>{label(f.failure_message_en, f.failure_message_ar)}</p>
      ))}
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        disabled={!Object.keys(edits).length}
        onClick={() => void save()}
      >
        {label("Save answers", "حفظ الإجابات")}
      </button>
    </fieldset>
  );
}

export function RoleFileField({
  question: q,
  answers,
  response,
  options,
  label,
  edit,
  upload,
  setError,
}: {
  question: RoleResponse["blueprint"]["questions"][number];
  answers: RoleResponse["answers"];
  response: RoleResponse;
  options: Pick<
    ReturnType<
      typeof useQuery<Awaited<ReturnType<typeof questionnaires.options>>>
    >,
    "data" | "isError" | "refetch"
  >;
  label: (en?: string | null, ar?: string | null) => string;
  edit: (key: string, v: RoleResponse["answers"][string]) => void;
  upload: (file: File) => void;
  setError: (message: string) => void;
}) {
  const key = q.question_key;
  const picked = Array.isArray(answers[key]) ? (answers[key] as string[]) : [];
  const names = new Map(
    options.data?.documents.map((d) => [d.id, d.original_filename]),
  );
  for (const id of picked)
    if (response.files[id]) names.set(id, response.files[id].original_filename);
  return (
    <fieldset key={key}>
      <legend>{label(q.text_en, q.text_ar)}</legend>
      {[...names].map(([id, name]) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={picked.includes(id)}
            onChange={(e) =>
              edit(
                key,
                e.target.checked
                  ? [...picked, id]
                  : picked.filter((k) => k !== id),
              )
            }
          />
          {name}
        </label>
      ))}
      {options.data?.upload && (
        <input
          type="file"
          aria-label={label(q.text_en, q.text_ar)}
          accept={options.data.upload.allowed_mime_types.join(",")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file && options.data?.upload) {
              if (file.size > options.data.upload.max_size_bytes)
                setError(
                  label(
                    "This file exceeds the upload size limit.",
                    "يتجاوز الملف حد الحجم المسموح.",
                  ),
                );
              else upload(file);
            }
          }}
        />
      )}
      {options.isError && (
        <button type="button" onClick={() => void options.refetch()}>
          {label("Reload files", "إعادة تحميل الملفات")}
        </button>
      )}
    </fieldset>
  );
}

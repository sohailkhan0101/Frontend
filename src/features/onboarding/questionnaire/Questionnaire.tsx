import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QuestionSheet } from "../../admin/forms/FormPreview";
import { evaluate, type Answers } from "../../admin/forms/rules";
import { RoleFileField } from "../../reviews/RoleQuestions";
import { questionnaires, type RoleResponse } from "../../reviews/workerRole";
import { apiError } from "../../../api/client";
import { PageHeading } from "../../../components/common/PageHeading";
import { Button } from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import "../../admin/forms/forms.css";

export function Questionnaire({
  roleName,
  rows,
  save,
  upload,
  onContinue,
  onBack,
  reopen,
}: {
  roleName: string;
  rows: RoleResponse[];
  save: (row: RoleResponse, changes: Answers) => Promise<RoleResponse>;
  upload?: (
    row: RoleResponse,
    key: string,
    file: File,
  ) => Promise<RoleResponse>;
  onContinue: () => void;
  onBack: () => void;
  reopen: () => void;
}) {
  const { t, locale } = usePreferences(),
    ar = locale === "ar";
  const label = (en?: string | null, arabic?: string | null) =>
    (ar ? arabic || en : en || arabic) || "";
  const [edits, setEdits] = useState<Record<string, Answers>>({});
  const [invalid, setInvalid] = useState<{ id: string; key: string }>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [stale, setStale] = useState(false);
  const lock = useRef(false),
    body = useRef<HTMLDivElement>(null);
  const options = useQuery({
    queryKey: [
      "onboarding-questionnaire-files",
      rows.map((r) => r.response_id),
    ],
    enabled:
      !!upload &&
      rows.some((r) =>
        r.blueprint.questions.some((q) => q.question_type === "file"),
      ),
    queryFn: questionnaires.options,
  });
  function edit(id: string, key: string, value: Answers[string]) {
    setEdits((old) => ({ ...old, [id]: { ...old[id], [key]: value } }));
    setInvalid(undefined);
  }
  async function flush(row: RoleResponse) {
    const pending = edits[row.response_id] ?? {};
    const visible = evaluate(row.blueprint, {
      ...row.answers,
      ...pending,
    }).visible;
    const changes = Object.fromEntries(
      visible
        .filter((q) => q.question_key in pending)
        .map((q) => [q.question_key, pending[q.question_key]]),
    );
    if (!Object.keys(changes).length) return row;
    const saved = await save(row, changes);
    setEdits((old) => ({ ...old, [row.response_id]: {} }));
    return saved;
  }
  async function write(action: () => Promise<void>) {
    if (lock.current || stale) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      const failure = apiError(problem);
      setStale(
        !failure.status || failure.status === 409 || failure.status >= 500,
      );
      setError(
        failure.safeMessage ||
          label(
            "Unable to save answers. Check the saved questionnaire before trying again.",
            "تعذر حفظ الإجابات. راجع الاستبيان المحفوظ قبل المحاولة مجددًا.",
          ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function advance() {
    for (const row of rows) {
      const answers = { ...row.answers, ...edits[row.response_id] };
      if (
        row.is_required === false &&
        !Object.values(answers).some(
          (v) => v != null && v !== "" && (!Array.isArray(v) || v.length),
        )
      )
        continue;
      const missing = evaluate(row.blueprint, answers).visible.find((q) => {
        const v = answers[q.question_key];
        return (
          q.is_required &&
          (v == null ||
            (typeof v === "string" && !v.trim()) ||
            (Array.isArray(v) && !v.length))
        );
      });
      if (missing) {
        setInvalid({ id: row.response_id, key: missing.question_key });
        requestAnimationFrame(() =>
          body.current
            ?.querySelector<HTMLElement>(
              '[data-response="' +
                CSS.escape(row.response_id) +
                '"] [data-question="' +
                CSS.escape(missing.question_key) +
                '"]',
            )
            ?.focus(),
        );
        return;
      }
    }
    void write(async () => {
      for (const row of rows) await flush(row);
      onContinue();
    });
  }
  return (
    <div ref={body} className="forms-workspace forms-stack">
      <PageHeading title={t("roleQuestionnaire")} body={roleName} />
      {rows.map((row) => (
        <fieldset
          key={row.response_id}
          data-response={row.response_id}
          disabled={busy || stale}
          className="forms-card forms-preview-sheet"
        >
          <QuestionSheet
            blueprint={row.blueprint}
            locale={locale}
            answers={{ ...row.answers, ...edits[row.response_id] }}
            invalid={invalid?.id === row.response_id ? invalid.key : undefined}
            onChange={(k, v) => edit(row.response_id, k, v)}
            renderFile={
              upload
                ? (q) => (
                    <RoleFileField
                      question={q}
                      response={row}
                      answers={{ ...row.answers, ...edits[row.response_id] }}
                      options={options}
                      label={label}
                      edit={(k, v) => edit(row.response_id, k, v)}
                      setError={setError}
                      upload={(file) =>
                        void write(async () => {
                          const current = await flush(row);
                          await upload(current, q.question_key, file);
                        })
                      }
                    />
                  )
                : undefined
            }
          />
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
      {stale && (
        <Button variant="secondary" onClick={reopen}>
          {label("Reload saved answers", "إعادة تحميل الإجابات المحفوظة")}
        </Button>
      )}
      <div className="step-actions">
        <Button variant="ghost" disabled={busy} onClick={onBack}>
          {label("Back to Work & skills", "العودة إلى العمل والمهارات")}
        </Button>
        <Button disabled={busy || stale} onClick={advance}>
          {busy ? t("working") : t("next")}
        </Button>
      </div>
    </div>
  );
}

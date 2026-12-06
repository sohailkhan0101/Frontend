import { useState } from "react";
import { Button } from "../../components/ui/primitives";
import { AnswerField } from "../admin/forms/FormPreview";
import { evaluate, type Answers } from "../admin/forms/rules";
import { RoleFileField } from "../reviews/RoleQuestions";
import { jobQuestions, type RoleResponse } from "../reviews/workerRole";
import { missingRequiredAnswer } from "../onboarding/questionnaire/requiredAnswer";
import { ApiError, apiError, needsReconciliation } from "../../api/client";
import { useHiringAction, useHiringRead, useHiringText } from "./shared";

export function JobAnswers({
  job,
  initial,
  submit,
  exit,
}: {
  job: string;
  initial: RoleResponse[];
  submit: () => Promise<void>;
  exit: () => void;
}) {
  const { say, local, locale } = useHiringText(),
    action = useHiringAction();
  const [rows, setRows] = useState(initial),
    [edits, setEdits] = useState<Record<string, Answers>>({}),
    [conflict, setConflict] = useState<string[]>(),
    [problem, setProblem] = useState(""),
    [saved, setSaved] = useState(false),
    [showRequired, setShowRequired] = useState(false);
  const files = useHiringRead(
    ["job-file-options", job],
    jobQuestions.options,
    rows.some((f) =>
      f.blueprint.questions.some((q) => q.question_type === "file"),
    ),
  );
  function edit(id: string, key: string, value: Answers[string]) {
    setSaved(false);
    setEdits((old) => ({ ...old, [id]: { ...old[id], [key]: value } }));
  }
  function replace(f: RoleResponse) {
    setRows((old) => old.map((r) => (r.response_id === f.response_id ? f : r)));
  }
  async function persist(f: RoleResponse) {
    const draft = edits[f.response_id] ?? {},
      answers = { ...f.answers, ...draft };
    const { visible } = evaluate(f.blueprint, answers);
    const changed = Object.fromEntries(
      visible
        .filter((q) => Object.hasOwn(draft, q.question_key))
        .map((q) => [q.question_key, draft[q.question_key]]),
    );
    const updated = Object.keys(changed).length
      ? await jobQuestions.save(job, f, changed)
      : f;
    replace(updated);
    setEdits((old) => ({ ...old, [f.response_id]: {} }));
    return updated;
  }
  async function attempt(work: () => Promise<void>) {
    await action.run(async () => {
      setProblem("");
      try {
        await work();
      } catch (e) {
        if (needsReconciliation(apiError(e))) {
          setConflict([]);
          const fresh = await jobQuestions.open(job);
          const different = fresh.flatMap((f) => {
            const prev = rows.find((r) => r.response_id === f.response_id);
            return f.blueprint.questions
              .filter(
                (q) =>
                  JSON.stringify(prev?.answers[q.question_key]) !==
                  JSON.stringify(f.answers[q.question_key]),
              )
              .map((q) => local(q.text_en, q.text_ar));
          });
          setRows(fresh);
          setConflict(different);
        }
        throw e;
      }
    });
  }
  async function save(mode: "save" | "exit" | "submit") {
    await attempt(async () => {
      const currentRows: RoleResponse[] = [];
      for (const f of rows) currentRows.push(await persist(f));
      if (mode === "submit") {
        setShowRequired(true);
        for (const current of currentRows) {
          const missing = missingRequiredAnswer(current);
          if (missing)
            throw new ApiError(
              "missing_answer",
              422,
              0,
              {},
              undefined,
              say("Answer required", "إجابة مطلوبة") +
                " · " +
                local(missing.text_en, missing.text_ar),
            );
        }
      }
      setSaved(true);
      if (mode === "submit") await submit();
      else if (mode === "exit") exit();
    });
  }
  return (
    <>
      <fieldset className="form-stack" disabled={action.busy || !!conflict}>
        {rows.map((f) => {
          const answers = { ...f.answers, ...edits[f.response_id] },
            rules = evaluate(f.blueprint, answers),
            missing = showRequired
              ? missingRequiredAnswer(f, answers)
              : undefined;
          return (
            <section className="review-form forms-preview" key={f.response_id}>
              <h2>{local(f.blueprint.title_en, f.blueprint.title_ar)}</h2>
              <p>
                {local(
                  f.blueprint.instructions_en,
                  f.blueprint.instructions_ar,
                )}
              </p>
              {missing && (
                <p role="alert">
                  {say("Answer required", "إجابة مطلوبة")} ·{" "}
                  {local(missing.text_en, missing.text_ar)}
                </p>
              )}
              {rules.visible.map((q) =>
                q.question_type === "file" ? (
                  <RoleFileField
                    key={q.question_key}
                    question={q}
                    answers={answers}
                    response={f}
                    options={files}
                    label={local}
                    edit={(k, v) => edit(f.response_id, k, v)}
                    setError={setProblem}
                    upload={(file) =>
                      void attempt(async () => {
                        const current = await persist(f);
                        replace(
                          await jobQuestions.upload(
                            job,
                            current,
                            q.question_key,
                            file,
                          ),
                        );
                      })
                    }
                  />
                ) : (
                  <AnswerField
                    key={q.question_key}
                    question={q}
                    label={local}
                    ar={locale === "ar"}
                    answer={answers[q.question_key]}
                    onChange={(v) => edit(f.response_id, q.question_key, v)}
                  />
                ),
              )}
              {rules.feedback.map((rule) => (
                <p key={rule.group}>
                  {local(rule.failure_message_en, rule.failure_message_ar)}
                </p>
              ))}
            </section>
          );
        })}
        <div className="discovery-links">
          <Button onClick={() => void save("submit")}>
            {say("Submit application", "إرسال الطلب")}
          </Button>
          {!!rows.length && (
            <>
              <Button variant="secondary" onClick={() => void save("exit")}>
                {say("Save and exit", "حفظ وخروج")}
              </Button>
              <button onClick={() => void save("save")}>
                {say("Save answers", "حفظ الإجابات")}
              </button>
            </>
          )}
        </div>
      </fieldset>
      {saved && <p role="status">{say("Answers saved", "تم حفظ الإجابات")}</p>}
      {conflict && (
        <section>
          <p>
            {say(
              "Review the saved answers before continuing.",
              "راجع الإجابات المحفوظة قبل المتابعة.",
            )}{" "}
            {conflict.join(" · ")}
          </p>
          <button
            onClick={() => {
              setEdits({});
              setConflict(undefined);
            }}
          >
            {say("Use saved answers", "استخدام الإجابات المحفوظة")}
          </button>{" "}
          ·{" "}
          <button onClick={() => setConflict(undefined)}>
            {say("Keep my edits for review", "الاحتفاظ بتعديلاتي للمراجعة")}
          </button>
        </section>
      )}
      {(action.error || problem) && (
        <p role="alert">{problem || action.error}</p>
      )}
    </>
  );
}

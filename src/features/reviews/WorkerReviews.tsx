import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Select } from "../../components/ui/Select";
import { usePreferences } from "../../stores/preferences";

import { EducationCorrection } from "./EducationCorrection";
import { isEducationKey, type EducationKey } from "./educationFields";
import { ReviewSession } from "./ReviewSession";
import { apiError } from "../../api/client";
import { searchRoles, roleText } from "../../api/taxonomy.api";
import { AnswerField } from "../admin/forms/FormPreview";
import { evaluate } from "../admin/forms/rules";
import { reviewsApi, word, type Summary } from "./data";
import { previewWorker } from "./preview";
import { roleWorkflow, type WorkerForm } from "./workerRole";
import "./reviews.css";

export function WorkerReviews() {
  return (
    <ReviewSession>
      {(preview) => <WorkerPage preview={preview} />}
    </ReviewSession>
  );
}
function WorkerPage({ preview }: { preview: boolean }) {
  const { locale } = usePreferences(),
    ar = locale === "ar",
    t = (e: string, a: string) => (ar ? a : e),
    nav = useNavigate();
  const [id, setId] = useState(""),
    [messages, setMessages] = useState(false),
    [offset, page] = useState(0),
    [edit, setEdit] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [education, setEducation] = useState<{
    recordId: string;
    field: EducationKey;
    instruction: string;
  }>();
  const store = preview ? previewWorker : reviewsApi;
  const list = useQuery({
    queryKey: ["mine", offset],
    enabled: !id && !messages && !edit,
    queryFn: () => store.mine(offset, 10),
  });
  const notes = useQuery({
    queryKey: ["notes", offset],
    enabled: messages && !id,
    queryFn: () => store.notifications(offset, 10),
  });
  const own = useQuery({
    queryKey: ["own", id],
    enabled: !!id,
    queryFn: () => store.own(id),
  });
  const r = own.data;
  const back = () => {
    setId("");
    setEdit(false);
    setError("");
  };
  async function amend() {
    if (busy) return;
    setBusy(true);
    try {
      await store.amend();
      nav(preview ? "/preview/personal" : "/onboarding/personal");
    } catch {
      setError(t("Could not reopen the profile.", "تعذّر فتح الملف للتعديل."));
    } finally {
      setBusy(false);
    }
  }
  const active = id ? own : messages ? notes : list;
  return (
    <main className="worker-reviews">
      <Link to={preview ? "/preview/profile" : "/profile"}>
        {t("My profile", "ملفي")}
      </Link>
      <h1>{t("My reviews", "مراجعاتي")}</h1>
      {edit ? (
        <RoleSubmission
          preview={preview}
          revision={r}
          back={() => setEdit(false)}
          done={(newId) => {
            setId(newId);
            setEdit(false);
            if (id === newId) void own.refetch();
          }}
        />
      ) : id ? (
        <>
          <button onClick={back}>{t("Back", "رجوع")}</button>
          {r && (
            <>
              <h2>
                {word(r.review_scope, ar)} · {word(r.status, ar)}
              </h2>
              <p>
                {t("Submission", "النسخة")} {r.revision} ·{" "}
                {new Date(r.submitted_at).toLocaleDateString(locale)}
              </p>
              {r.corrections.map((c, i) => (
                <p key={i}>
                  <strong>
                    {c.field_key.startsWith("forms.")
                      ? word("forms", ar)
                      : word(c.field_key.split(".").at(-1) || "personal", ar)}
                  </strong>{" "}
                  · {c.instruction}
                  {r.review_scope === "profile" &&
                    r.status === "changes_requested" &&
                    isEducationKey(c.field_key) &&
                    c.target_record_id && (
                      <button
                        type="button"
                        className="review-link"
                        onClick={() => {
                          if (c.target_record_id && isEducationKey(c.field_key))
                            setEducation({
                              recordId: c.target_record_id,
                              field: c.field_key,
                              instruction: c.instruction,
                            });
                        }}
                      >
                        {t("Edit field", "تعديل الحقل")}
                      </button>
                    )}
                </p>
              ))}
              {education && (
                <EducationCorrection
                  {...education}
                  ar={ar}
                  preview={preview}
                  close={() => setEducation(undefined)}
                />
              )}
              <h3>{t("History", "السجل")}</h3>
              <ul>
                {r.history.map((h, i) => (
                  <li key={i}>
                    {word(h.action_type, ar)} ·{" "}
                    {new Date(h.occurred_at).toLocaleString(locale)}
                  </li>
                ))}
              </ul>
              {r.review_scope === "profile" &&
                r.status === "changes_requested" && (
                  <Link
                    to={preview ? "/preview/personal" : "/onboarding/personal"}
                  >
                    {t("Correct profile", "تصحيح الملف")}
                  </Link>
                )}
              {r.review_scope === "profile" && r.status === "approved" && (
                <button disabled={busy} onClick={() => void amend()}>
                  {t("Amend profile", "تعديل الملف")}
                </button>
              )}
              {r.review_scope === "role" &&
                ["approved", "changes_requested"].includes(r.status) && (
                  <button onClick={() => setEdit(true)}>
                    {t("Revise role", "تعديل الدور")}
                  </button>
                )}
            </>
          )}
        </>
      ) : (
        <>
          <div className="review-tools">
            <button
              aria-pressed={!messages}
              onClick={() => {
                setMessages(false);
                page(0);
              }}
            >
              {t("Reviews", "المراجعات")}
            </button>
            <button
              aria-pressed={messages}
              onClick={() => {
                setMessages(true);
                page(0);
              }}
            >
              {t("Decision messages", "رسائل القرارات")}
            </button>
            <button onClick={() => setEdit(true)}>
              {t("Add work role", "إضافة دور مهني")}
            </button>
          </div>
          {messages ? (
            <ul>
              {notes.data?.map((n) => (
                <li key={n.id}>
                  <button onClick={() => setId(n.review_id)}>{n.title}</button>{" "}
                  {n.message} ·{" "}
                  {new Date(n.created_at).toLocaleDateString(locale)}
                </li>
              ))}
            </ul>
          ) : (
            <ul>
              {list.data?.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setId(r.id)}>
                    {word(r.review_scope, ar)} · {word(r.status, ar)}
                  </button>{" "}
                  {new Date(r.submitted_at).toLocaleDateString(locale)}
                </li>
              ))}
            </ul>
          )}
          {!active.isPending &&
            !active.isError &&
            !(messages ? notes.data : list.data)?.length && (
              <p>{t("No records to display.", "لا توجد سجلات.")}</p>
            )}
          <div className="review-tools">
            <button disabled={!offset} onClick={() => page(offset - 10)}>
              {t("Previous", "السابق")}
            </button>
            <button
              disabled={(messages ? notes.data : list.data)?.length !== 10}
              onClick={() => page(offset + 10)}
            >
              {t("Next", "التالي")}
            </button>
          </div>
        </>
      )}
      {active.isError && (
        <p role="alert">
          {t("Could not load reviews.", "تعذّر تحميل المراجعات.")}{" "}
          <button onClick={() => void active.refetch()}>
            {t("Retry", "إعادة المحاولة")}
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
export function RegistrationQuestions({
  roleId,
  back,
  done,
}: {
  roleId: string;
  back: () => void;
  done: () => void;
}) {
  const { locale } = usePreferences();
  const forms = useQuery({
    queryKey: ["registration-questions", roleId],
    queryFn: () => roleWorkflow.open(roleId),
    enabled: true,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (forms.isPending)
    return (
      <p>{locale === "ar" ? "جارٍ تحميل الأسئلة…" : "Loading questions…"}</p>
    );
  if (forms.isError)
    return (
      <p role="alert">
        <button onClick={() => void forms.refetch()}>
          {locale === "ar" ? "إعادة المحاولة" : "Retry loading questions"}
        </button>{" "}
        <button onClick={back}>{locale === "ar" ? "رجوع" : "Back"}</button>
      </p>
    );
  return (
    <RoleSubmission
      registration={{ id: roleId, forms: forms.data }}
      preview={false}
      back={back}
      done={done}
    />
  );
}
function RoleSubmission({
  preview,
  revision,
  registration,
  back,
  done,
}: {
  preview: boolean;
  revision?: Summary;
  registration?: { id: string; forms: WorkerForm[] };
  back: () => void;
  done: (id: string) => void;
}) {
  const { locale } = usePreferences(),
    ar = locale === "ar",
    t = (e: string, a: string) => (ar ? a : e);
  const [search, find] = useState(""),
    [role, choose] = useState(registration?.id ?? ""),
    [experience, setExperience] = useState(""),
    [forms, setForms] = useState<WorkerForm[] | undefined>(registration?.forms),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [answers, setAnswers] = useState<Record<string, WorkerForm["answers"]>>(
      () =>
        Object.fromEntries(
          (registration?.forms ?? []).map((f) => [f.response_id, f.answers]),
        ),
    );
  const roles = useQuery({
    queryKey: ["choices", search],
    enabled: !preview && !forms,
    queryFn: () => searchRoles(search),
  });
  const sampleRoles = [
    ["usher", "Event Usher", "مرشد فعاليات"],
    ["av", "AV Technician", "فني صوت وصورة"],
  ];
  const fileOptions = useQuery({
    queryKey: ["file-options"],
    enabled:
      !preview &&
      !!forms?.some((f) =>
        f.blueprint.questions.some((q) => q.question_type === "file"),
      ),
    queryFn: roleWorkflow.options,
  });
  const label = (en?: string | null, arabic?: string | null) =>
    (ar ? arabic : en) || en || arabic || "";
  const change = (
    form: WorkerForm,
    key: string,
    val: WorkerForm["answers"][string],
  ) => {
    const next = { ...answers[form.response_id], [key]: val };
    const visible = evaluate(form.blueprint, next).visible;
    setAnswers((old) => ({
      ...old,
      [form.response_id]: Object.fromEntries(
        Object.entries(next).filter(([k]) =>
          visible.some((q) => q.question_key === k),
        ),
      ),
    }));
  };
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(
        apiError(e).status === 409
          ? t(
              "This submission changed. Reopen it before retrying.",
              "تغيّرت النسخة. أعد فتحها قبل المحاولة.",
            )
          : apiError(e).safeMessage ||
              t(
                "Could not save. Check the answers and retry.",
                "تعذّر الحفظ. تحقق من الإجابات.",
              ),
      );
    } finally {
      setBusy(false);
    }
  }
  const years = experience.trim() ? Number(experience) : undefined;
  async function open() {
    if (!preview) await roleWorkflow.stage(role, years);
    const loaded = preview ? [] : await roleWorkflow.open(role);
    setForms(loaded);
    setAnswers(
      Object.fromEntries(loaded.map((f) => [f.response_id, f.answers])),
    );
  }
  async function submit() {
    if (preview) {
      const r = sampleRoles.find((r) => r[0] === role)!;
      done(previewWorker.submitRole([r[1], r[2]], years, revision).id);
      return;
    }
    for (const f of forms ?? []) {
      const a = answers[f.response_id] ?? {},
        delta: WorkerForm["answers"] = {};
      for (const k of new Set([...Object.keys(f.answers), ...Object.keys(a)]))
        if (JSON.stringify(f.answers[k]) !== JSON.stringify(a[k]))
          delta[k] = a[k] ?? null;
      if (Object.keys(delta).length) {
        const updated = await roleWorkflow.save(role, f, delta);
        setForms((old) =>
          old?.map((x) => (x.response_id === f.response_id ? updated : x)),
        );
      }
    }
    if (registration) {
      done(role);
      return;
    }
    done((await roleWorkflow.submit(role, years, revision)).id);
  }
  return (
    <>
      <button onClick={back} disabled={busy}>
        {t("Back", "رجوع")}
      </button>
      <form
        className="review-form"
        onSubmit={(e) => {
          e.preventDefault();
          void run(forms ? submit : open);
        }}
      >
        <fieldset disabled={busy}>
          <legend>{t("Occupational role", "الدور المهني")}</legend>
          {!forms ? (
            <>
              <label>
                {t("Search roles", "البحث عن دور")}
                <input
                  value={search}
                  onChange={(e) => {
                    find(e.target.value);
                    choose("");
                  }}
                />
              </label>
              <Select
                label={t("Role", "الدور")}
                value={role}
                onValueChange={choose}
              >
                <option value="">{t("Choose a role", "اختر دوراً")}</option>
                {preview
                  ? sampleRoles
                      .filter((r) =>
                        r
                          .join(" ")
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((r) => (
                        <option key={r[0]} value={r[0]}>
                          {ar ? r[2] : r[1]}
                        </option>
                      ))
                  : roles.data?.map((r) => (
                      <option key={r.id} value={r.id}>
                        {roleText(r, locale).name}
                      </option>
                    ))}
              </Select>
              <label>
                {word("experience_years", ar)}
                <input
                  type="number"
                  min="0"
                  step=".01"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              {!registration && (
                <button type="button" onClick={() => setForms(undefined)}>
                  {t("Change role or experience", "تعديل الدور أو الخبرة")}
                </button>
              )}
              {!forms.length && (
                <p>
                  {t(
                    "This role has no attached questions.",
                    "لا توجد أسئلة مرتبطة بهذا الدور.",
                  )}
                </p>
              )}
              {forms.map((f) => (
                <div key={f.response_id}>
                  <h3>{label(f.blueprint.title_en, f.blueprint.title_ar)}</h3>
                  {evaluate(
                    f.blueprint,
                    answers[f.response_id] ?? {},
                  ).visible.map((q) =>
                    q.question_type !== "file" ? (
                      <AnswerField
                        key={q.question_key}
                        question={q}
                        answer={answers[f.response_id]?.[q.question_key]}
                        label={label}
                        ar={ar}
                        onChange={(v) => change(f, q.question_key, v)}
                      />
                    ) : (
                      <fieldset key={q.question_key}>
                        <legend>{label(q.text_en, q.text_ar)}</legend>
                        {Array.isArray(
                          answers[f.response_id]?.[q.question_key],
                        ) &&
                          (
                            answers[f.response_id][q.question_key] as string[]
                          ).map((fileId, index) => (
                            <button
                              key={fileId}
                              type="button"
                              onClick={() =>
                                void run(async () => {
                                  const blob = await roleWorkflow.download(
                                      f.response_id,
                                      fileId,
                                    ),
                                    url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download =
                                    fileOptions.data?.documents.find(
                                      (d) => d.id === fileId,
                                    )?.original_filename || "attachment";
                                  a.click();
                                  setTimeout(
                                    () => URL.revokeObjectURL(url),
                                    1000,
                                  );
                                })
                              }
                            >
                              {t("Download attachment", "تنزيل المرفق")}{" "}
                              {index + 1}
                            </button>
                          ))}
                        {fileOptions.isError && (
                          <button
                            type="button"
                            onClick={() => void fileOptions.refetch()}
                          >
                            {t(
                              "Retry file options",
                              "إعادة تحميل خيارات الملفات",
                            )}
                          </button>
                        )}
                        {fileOptions.data?.documents.map((doc) => {
                          const raw = answers[f.response_id]?.[q.question_key],
                            value = Array.isArray(raw) ? raw : [];
                          return (
                            <label key={doc.id}>
                              <input
                                type="checkbox"
                                checked={value.includes(doc.id)}
                                onChange={(e) =>
                                  change(
                                    f,
                                    q.question_key,
                                    e.target.checked
                                      ? [...value, doc.id]
                                      : value.filter((id) => id !== doc.id),
                                  )
                                }
                              />
                              {doc.original_filename}
                            </label>
                          );
                        })}
                        {fileOptions.data?.upload && (
                          <input
                            aria-label={label(q.text_en, q.text_ar)}
                            type="file"
                            accept={fileOptions.data.upload.allowed_mime_types.join(
                              ",",
                            )}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (
                                fileOptions.data?.upload &&
                                file.size >
                                  fileOptions.data.upload.max_size_bytes
                              ) {
                                setError(
                                  t(
                                    "File exceeds the upload limit.",
                                    "يتجاوز حجم الملف الحد المسموح.",
                                  ),
                                );
                                return;
                              }
                              void run(async () => {
                                const updated = await roleWorkflow.upload(
                                  role,
                                  f,
                                  q.question_key,
                                  file,
                                );
                                setForms((old) =>
                                  old?.map((x) =>
                                    x.response_id === f.response_id
                                      ? updated
                                      : x,
                                  ),
                                );
                                setAnswers((old) => ({
                                  ...old,
                                  [f.response_id]: {
                                    ...old[f.response_id],
                                    [q.question_key]:
                                      updated.answers[q.question_key],
                                  },
                                }));
                              });
                            }}
                          />
                        )}
                      </fieldset>
                    ),
                  )}
                </div>
              ))}
            </>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy || !role} type="submit">
          {forms
            ? registration
              ? t("Save answers", "حفظ الإجابات")
              : t("Submit for review", "إرسال للمراجعة")
            : t("Continue", "متابعة")}
        </button>
      </form>
    </>
  );
}

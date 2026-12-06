import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { PublicShell } from "../../layouts/PublicShell";
import { ReviewSession } from "../reviews/ReviewSession";
import { guestPreview } from "../../app/guestPreview";
import { ReadState, Pages } from "../jobs/discoveryUi";
import { activeStages, hiring } from "./data";
import { useHiringAction, useHiringRead, useHiringText } from "./shared";
import { jobQuestions } from "../reviews/workerRole";
import { JobAnswers } from "./JobAnswers";
import { discoveryApi } from "../../api/discovery.api";
import { apiError } from "../../api/client";
import { Button } from "../../components/ui/primitives";

export function WorkerHiring() {
  const location = useLocation(),
    { id } = useParams();
  return (
    <ReviewSession>
      {() => (
        <PublicShell preview={guestPreview ? "signed-in" : undefined}>
          <main className="discovery-events" key={location.pathname}>
            {location.pathname.endsWith("/apply") && id ? (
              <ApplicationForm job={id} />
            ) : (
              <WorkerHistory
                invitation={location.pathname.startsWith("/invitations")}
                id={id}
              />
            )}
          </main>
        </PublicShell>
      )}
    </ReviewSession>
  );
}
function WorkerHistory({
  invitation,
  id,
}: {
  invitation: boolean;
  id?: string;
}) {
  const { say, local, when, status } = useHiringText(),
    [params, setParams] = useSearchParams(),
    page = Math.max(1, Number(params.get("page")) || 1);
  const label = invitation
    ? say("Invitations", "الدعوات")
    : say("My applications", "طلباتي");
  const base = invitation ? "/invitations" : "/applications";
  const [reason, setReason] = useState(""),
    [confirm, setConfirm] = useState(false);
  const list = useHiringRead(
    ["worker-list", base, page],
    async () =>
      invitation
        ? await hiring.invitations(page)
        : await hiring.applications(page),
    !id,
  );
  const app = useHiringRead(
    ["worker-detail", id],
    () => hiring.detail(id!),
    !!id && !invitation,
  );
  const invite = useHiringRead(
    ["worker-invite", id],
    () => hiring.invitation(id!),
    !!id && invitation,
  );
  const action = useHiringAction(),
    record = invitation ? invite.data : app.data;
  const query = id ? (invitation ? invite : app) : list;
  return (
    <>
      <nav className="discovery-links">
        <Link to="/jobs">{say("Find jobs", "البحث عن وظائف")}</Link>
        <Link to="/applications">{say("My applications", "طلباتي")}</Link>
        <Link to="/invitations">{say("Invitations", "الدعوات")}</Link>
      </nav>
      <section className="opportunity-card discovery-stack">
        <h1>{label}</h1>
        {query.isPending || query.isError ? (
          <ReadState error={query.error} retry={query.refetch} />
        ) : id ? (
          record ? (
            <>
              <h2>{local(record.title_en, record.title_ar)}</h2>
              <strong>{status(record.status)}</strong>
              {app.data && (
                <>
                  <p>
                    {local(app.data.role_name_en, app.data.role_name_ar)} ·{" "}
                    {when(app.data.submitted_at, app.data.timezone)}
                  </p>
                  {!!app.data.selected_periods.length && (
                    <>
                      <h3>{say("Confirmed work", "العمل المؤكد")}</h3>
                      {app.data.selected_periods.map((p) => (
                        <p key={p.starts_at}>
                          {local(p.shift_name_en, p.shift_name_ar)}{" "}
                          {when(p.starts_at, app.data!.timezone)} –{" "}
                          {when(p.ends_at, app.data!.timezone)}
                        </p>
                      ))}
                    </>
                  )}
                  {activeStages.includes(record.status) && (
                    <Button
                      variant="secondary"
                      onClick={() => setConfirm(true)}
                    >
                      {say("Withdraw application", "سحب الطلب")}
                    </Button>
                  )}
                </>
              )}
              {invite.data && (
                <>
                  <p>
                    {when(invite.data.invited_at, "Asia/Riyadh")}
                    {invite.data.responded_at &&
                      " · " + when(invite.data.responded_at, "Asia/Riyadh")}
                  </p>
                  {record.status === "accepted" && (
                    <>
                      <strong>
                        {say("Interest confirmed", "تم تأكيد الاهتمام")}
                      </strong>
                      <Link
                        to={"/jobs/" + record.job_opportunity_id}
                        state={{
                          apply: true,
                          origin: guestPreview ? "/jobs-signed-in" : "/jobs",
                        }}
                      >
                        {say("Continue to job", "متابعة إلى الوظيفة")}
                      </Link>
                    </>
                  )}
                  {record.status === "pending" && (
                    <>
                      <Button
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            await hiring.reply(
                              id,
                              record.row_version,
                              "accepted",
                            );
                          })
                        }
                      >
                        {say("Accept invitation", "قبول الدعوة")}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setConfirm(true)}
                      >
                        {say("Decline invitation", "رفض الدعوة")}
                      </Button>
                    </>
                  )}
                </>
              )}
              {confirm &&
                (record.status === "pending" ||
                  activeStages.includes(record.status)) && (
                  <form
                    className="form-stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void action.run(async () => {
                        if (invitation)
                          await hiring.reply(
                            id,
                            record.row_version,
                            "declined",
                            reason || undefined,
                          );
                        else
                          await hiring.withdraw(
                            id,
                            record.row_version,
                            reason || undefined,
                          );
                        setConfirm(false);
                      });
                    }}
                  >
                    {!invitation && (
                      <p>
                        {say(
                          "Withdrawing is final. You cannot apply again for this job.",
                          "سحب الطلب نهائي ولن تتمكن من التقديم لهذه الوظيفة مجدداً.",
                        )}
                      </p>
                    )}
                    <label>
                      {say("Reason (optional)", "السبب (اختياري)")}
                      <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </label>
                    <Button disabled={action.busy} type="submit">
                      {say("Confirm", "تأكيد")}
                    </Button>
                    <button type="button" onClick={() => setConfirm(false)}>
                      {say("Cancel", "إلغاء")}
                    </button>
                  </form>
                )}
            </>
          ) : (
            <p>
              {say("This invitation is unavailable.", "هذه الدعوة غير متاحة.")}
            </p>
          )
        ) : (
          <>
            {list.data?.items.map((row) => (
              <article key={row.id} className="job-section-card">
                <Link to={base + "/" + row.id}>
                  {local(row.title_en, row.title_ar)}
                </Link>
                <p>
                  {status(row.status)} ·{" "}
                  {when(
                    "submitted_at" in row ? row.submitted_at : row.invited_at,
                    "Asia/Riyadh",
                  )}
                </p>
                {"role_name_en" in row &&
                  local(row.role_name_en, row.role_name_ar)}
                {"responded_at" in row && when(row.responded_at, "Asia/Riyadh")}
              </article>
            ))}
            {!list.data?.items.length && (
              <p>{say("No records yet.", "لا توجد سجلات بعد.")}</p>
            )}
            <Pages
              page={page}
              total={list.data?.pagination.total_pages ?? 0}
              change={(p) => setParams({ page: String(p) })}
            />
          </>
        )}
        {action.error && <p role="alert">{action.error}</p>}
      </section>
    </>
  );
}
function ApplicationForm({ job }: { job: string }) {
  const { say, local } = useHiringText(),
    navigate = useNavigate();
  const eligibility = useHiringRead(["apply-check", job], () =>
    discoveryApi.eligibility(job),
  );
  const origin =
    useLocation().state?.origin ?? (guestPreview ? "/jobs-signed-in" : "/jobs");
  const info = useHiringRead(["apply-job", job], () => discoveryApi.job(job));
  const forms = useQuery({
    queryKey: ["worker-job-forms", job],
    queryFn: () => jobQuestions.open(job),
    enabled:
      eligibility.data?.code === "eligible" &&
      eligibility.data.can_apply === true,
    refetchOnWindowFocus: false,
    retry: false,
  });
  if (
    eligibility.data?.code === "already_applied" &&
    eligibility.data.application_id
  )
    return (
      <Navigate
        replace
        to={"/applications/" + eligibility.data.application_id}
      />
    );
  async function submit() {
    try {
      const result = await hiring.submit(job);
      navigate("/applications/" + result.id, { replace: true });
    } catch (e) {
      if (
        !apiError(e).status ||
        apiError(e).status === 404 ||
        apiError(e).status >= 500
      ) {
        try {
          const check = await discoveryApi.eligibility(job);
          if (check.code === "already_applied" && check.application_id) {
            navigate("/applications/" + check.application_id);
            return;
          }
        } catch {
          for (let p = 1; ; p++) {
            const page = await hiring.applications(p);
            const match = page.items.find((a) => a.job_opportunity_id === job);
            if (match) {
              navigate("/applications/" + match.id);
              return;
            }
            if (!page.pagination.has_next) break;
          }
        }
      }
      throw e;
    }
  }
  return (
    <>
      <nav className="discovery-links">
        <Link to={"/jobs/" + job} state={{ origin }}>
          ← {say("Back to job", "العودة للوظيفة")}
        </Link>
        <Link to="/applications">{say("My applications", "طلباتي")}</Link>
      </nav>
      <section className="opportunity-card discovery-stack">
        <h1>{say("Job application", "طلب التوظيف")}</h1>
        <h2>{local(info.data?.title_en, info.data?.title_ar)}</h2>
        {!eligibility.data || eligibility.isError ? (
          <ReadState error={eligibility.error} retry={eligibility.refetch} />
        ) : eligibility.data.code !== "eligible" ||
          !eligibility.data.can_apply ? (
          <p>{eligibility.data.message}</p>
        ) : !forms.data || forms.isError ? (
          <ReadState error={forms.error} retry={forms.refetch} />
        ) : (
          <>
            <JobAnswers
              job={job}
              initial={forms.data}
              submit={submit}
              exit={() =>
                navigate("/jobs/" + job, {
                  state: { origin },
                })
              }
            />
          </>
        )}
      </section>
    </>
  );
}

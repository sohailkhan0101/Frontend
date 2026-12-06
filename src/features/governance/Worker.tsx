import { authApi } from "../../api/auth.api";
import { useHiringRead } from "../applications/shared";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useHiringText } from "../applications/shared";
import { ReviewSession } from "../reviews/ReviewSession";
import { PublicShell } from "../../layouts/PublicShell";
import { Notice } from "./contracts";
import {
  Pager,
  Results,
  useRead,
  useView,
  useWork,
  write,
  pageOf,
} from "./shared";
import { Evidence, PublicCatalogue, WorkerPolicies } from "./Policies";
import { PrivacyCases } from "./Privacy";
export const workerPages = [
  "notifications",
  "my-policies",
  "policy-history",
  "privacy-requests",
  "policies",
] as const;
export function WorkerGovernance({
  page,
}: {
  page: (typeof workerPages)[number];
}) {
  const body = (
    <main className="discovery-events">
      <section className="opportunity-card forms-workspace forms-stack governance-view">
        {page === "policies" ? (
          <PublicCatalogue />
        ) : page === "privacy-requests" ? (
          <PrivacyCases />
        ) : page === "policy-history" ? (
          <Evidence />
        ) : page === "my-policies" ? (
          <WorkerPolicies />
        ) : (
          <Notifications />
        )}
      </section>
    </main>
  );
  return page === "policies" ? (
    <PublicShell>{body}</PublicShell>
  ) : (
    <ReviewSession>
      {(preview) => (
        <PublicShell preview={preview ? "signed-in" : undefined}>
          {preview ? body : <WorkerAccess>{body}</WorkerAccess>}
        </PublicShell>
      )}
    </ReviewSession>
  );
}
export function noticeDestination(path: string | null) {
  return path &&
    /^\/(?:reviews|applications|invitations|assignments)\/[A-Za-z0-9-]+$/.test(
      path,
    )
    ? path
    : null;
}
function Notifications() {
  const { say, when } = useHiringText(),
    { page, size } = useView(),
    url = "/workers/me/notifications",
    q = useRead(url, pageOf(Notice), { page, page_size: size }),
    work = useWork(),
    nav = useNavigate();
  return (
    <>
      <h1>{say("Notifications", "الإشعارات")}</h1>
      <Results q={q}>
        {(l) => (
          <>
            {!l.items.length && (
              <p>{say("No notifications yet", "لا توجد إشعارات بعد")}</p>
            )}
            {l.items.map((n) => {
              const dest = noticeDestination(n.internal_path);
              async function mark(open: boolean) {
                if (!n.read_at)
                  await write(
                    url + "/" + encodeURIComponent(n.id) + "/read",
                    "PATCH",
                    undefined,
                    z.unknown(),
                  );
                if (open && dest) nav(dest);
              }
              return (
                <article className="opportunity-card forms-stack" key={n.id}>
                  <h2>{n.title}</h2>
                  <small>
                    {n.read_at
                      ? say("Read", "مقروء")
                      : say("Unread", "غير مقروء")}{" "}
                    · {when(n.created_at, "Asia/Riyadh")}
                  </small>
                  <p style={{ whiteSpace: "pre-line" }}>{n.body}</p>
                  <div className="forms-inline">
                    {dest && (
                      <button
                        disabled={work.busy}
                        onClick={() => void work.perform(() => mark(true))}
                      >
                        {say("Open", "فتح")}
                      </button>
                    )}
                    {!n.read_at && (
                      <button
                        disabled={work.busy}
                        onClick={() => void work.perform(() => mark(false))}
                      >
                        {say("Mark as read", "تحديد كمقروء")}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            <Pager
              total={l.pagination.total_items}
              pages={l.pagination.total_pages}
            />
          </>
        )}
      </Results>
      {work.error && <p role="alert">{work.error}</p>}
    </>
  );
}

function WorkerAccess({ children }: { children: ReactNode }) {
  const q = useHiringRead(["worker-governance-account"], authApi.me),
    { say } = useHiringText();
  return (
    <Results q={q}>
      {(account) =>
        account.roles.includes("user") && !account.must_change_password ? (
          <>{children}</>
        ) : (
          <p>{say("Worker access required", "يتطلب حساب عامل")}</p>
        )
      }
    </Results>
  );
}

import { Link, useParams, useLocation, useSearchParams } from "react-router-dom";
import { ReviewSession } from "../reviews/ReviewSession";
import { PublicShell } from "../../layouts/PublicShell";
import { ReadState, Pages } from "../jobs/discoveryUi";
import { useHiringRead, useHiringText } from "../applications/shared";
import { operations, type Booking } from "./data";
function BookingDetails({ booking: b }: { booking: Booking }) {
  const { local, when } = useHiringText();
  return (
    <>
      <p>
        {[
          local(b.event_name_en, b.event_name_ar),
          local(b.role_name_en, b.role_name_ar),
          local(b.venue_name_en, b.venue_name_ar),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>{local(b.location_details_en, b.location_details_ar)}</p>
      <strong>{b.timezone}</strong>
      <ul>
        {b.periods.map((p) => (
          <li key={p.occurrence_id || p.starts_at}>
            {local(p.shift_name_en, p.shift_name_ar)}{" "}
            {when(p.starts_at, b.timezone)} – {when(p.ends_at, b.timezone)}
          </li>
        ))}
      </ul>
    </>
  );
}
function Schedule() {
  const { say, local, locale, when } = useHiringText(),
    [params, set] = useSearchParams(),
    loc = useLocation(),
    updates = loc.pathname.endsWith("/updates"),
    all = params.get("view") === "all",
    page = Math.max(1, Number(params.get("page")) || 1),
    id = useParams().id || params.get("booking");
  const list = useHiringRead(
    ["bookings", page, all],
    () => operations.bookings(page, !all),
    !updates && !id,
  );
  const notices = useHiringRead(
    ["assignment-updates", page, locale],
    () => operations.updates(page),
    updates,
  );
  const detail = useHiringRead(
    ["booking", id],
    () => operations.find(id!),
    !!id && !updates,
  );
  const changes=useHiringRead(["past-assignment-updates",id,locale],async()=>{const found=[];for(let p=1;;p++){const result=await operations.updates(p);found.push(...result.items.filter(n=>n.assignment_id===id));if(!result.pagination.has_next)return found}},!!id&&detail.isSuccess&&!detail.data);
  const query = updates ? notices : id ? detail : list;
  return (
    <main className="discovery-events">
      <section className="opportunity-card discovery-stack">
        <h1>
          {updates
            ? say("Assignment updates", "تحديثات التكليفات")
            : say("My assignments", "تكليفاتي")}
        </h1>
        <nav className="discovery-links">
          <Link to="/assignments">{say("Upcoming", "القادمة")}</Link>
          <Link to="/assignments?view=all">
            {say("All confirmed work", "كل الأعمال المؤكدة")}
          </Link>
          <Link to="/assignments/updates">
            {say("Assignment updates", "تحديثات التكليفات")}
          </Link>
        </nav>
        {query.isPending || query.isError ? (
          <ReadState error={query.error} retry={() => void query.refetch()} />
        ) : updates ? (
          notices.data?.items.map((n) => (
            <article className="card" key={n.id}>
              <h2>{n.title}</h2>
              <small>{when(n.created_at, "Asia/Riyadh")}</small>
              <p style={{ whiteSpace: "pre-line" }}>{n.message}</p>
              <Link to={"/assignments?booking=" + n.assignment_id}>
                {say("View booking", "عرض التكليف")}
              </Link>
            </article>
          ))
        ) : id ? (
          detail.data ? (
            <>
              <h2>{local(detail.data.title_en, detail.data.title_ar)}</h2>
              <BookingDetails booking={detail.data} />
            </>
          ) : (
            <><p>
              {say(
                "This booking is no longer confirmed. Its notices remain in Assignment updates.",
                "لم يعد التكليف مؤكداً. راجع تحديثات التكليفات.",
              )}
            </p>{changes.data?.map(n=><p key={n.id} style={{whiteSpace:"pre-line"}}>{n.title} · {n.message}</p>)}{changes.isError&&<ReadState error={changes.error} retry={changes.refetch}/>}</>
          )
        ) : (
          list.data?.items.map((b) => (
            <details className="card" key={b.assignment_id}>
              <summary>{local(b.title_en, b.title_ar)}</summary>
              <BookingDetails booking={b} />
            </details>
          ))
        )}
        {((!id && !updates && list.data?.items.length === 0) ||
          (updates && notices.data?.items.length === 0)) && (
          <p>{say("No records to display.", "لا توجد سجلات لعرضها.")}</p>
        )}
        {!id && (
          <Pages
            page={page}
            total={
              (updates ? notices.data : list.data)?.pagination.total_pages ?? 0
            }
            change={(p) =>
              set({ ...Object.fromEntries(params), page: String(p) })
            }
          />
        )}
      </section>
    </main>
  );
}
export function WorkerAssignments() {
  return (
    <ReviewSession>
      {(preview) => (
        <PublicShell preview={preview ? "signed-in" : undefined}>
          <Schedule />
        </PublicShell>
      )}
    </ReviewSession>
  );
}

import { useEffect, useState } from "react";
import {
  accountApi,
  staffApi,
  type StaffAccount,
  type StaffRole,
  type RoleOption,
  type HistoryEntry,
} from "../../api/admin-staff.api";
import { apiError, needsReconciliation } from "../../api/client";
import { usePreferences } from "../../stores/preferences";
import { AdminPagination } from "./AdminPagination";
import { Dialog } from "../../components/ui/primitives";

export const statuses: Record<string, [string, string]> = {
  active: ["Active", "نشط"],
  suspended: ["Suspended", "موقوف"],
  pending_verification: ["Pending verification", "بانتظار التحقق"],
  closed: ["Closed", "مغلق"],
};
const actions: Record<string, [string, string]> = {
  staff_created: ["Account created", "تم إنشاء الحساب"],
  roles_changed: ["Roles changed", "تم تعديل الأدوار"],
  staff_deactivated: ["Access deactivated", "تم تعطيل الوصول"],
  staff_reactivated: ["Access restored", "تمت استعادة الوصول"],
  worker_restored: ["Worker restored", "تمت استعادة حساب العامل"],
  worker_suspended: ["Worker suspended", "تم إيقاف حساب العامل"],
};
type Props = {
  id: string;
  worker: boolean;
  roles: RoleOption[];
  back: () => void;
  changed: () => void;
  self: boolean;
};
export function AccountDetail({
  id,
  worker,
  roles,
  back,
  changed,
  self,
}: Props) {
  const { locale } = usePreferences();
  const ar = locale === "ar",
    i = ar ? 1 : 0;
  const [account, setAccount] = useState<StaffAccount>();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [page, setPage] = useState(1),
    [pages, setPages] = useState(1);
  const [revision, reload] = useState(0),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<"roles" | "access">();
  const [selected, select] = useState<StaffRole[]>([]),
    [reason, setReason] = useState("");
  const api = accountApi(worker);
  const [editOptions, setEditOptions] = useState<RoleOption[]>([]);
  const roleNames = (codes: string[]) =>
    codes
      .map((code) => {
        if (code === "user") return ar ? "عامل" : "Worker";
        const option = roles.find((r) => r.code === code);
        return ar ? option?.name_ar : option?.name_en;
      })
      .filter(Boolean)
      .join(ar ? "، " : ", ") || "—";
  const status = (s: string | null) => (s && statuses[s]?.[i]) || "—";
  const failure = (e: unknown) => {
    const problem = apiError(e);
    if (problem.status === 404)
      return ar
        ? "هذا الحساب غير متاح."
        : "This account is unavailable in this directory.";
    return (
      Object.values(problem.fields).join(" · ") ||
      problem.safeMessage ||
      (ar ? "تعذر إكمال الطلب." : "The request could not be completed.")
    );
  };
  useEffect(() => {
    let active = true;
    setError("");
    setAccount(undefined);
    setHistory([]);
    const service = accountApi(worker);
    Promise.all([service.detail(id), service.history(id, page)])
      .then(([row, log]) => {
        if (active) {
          setAccount(row);
          setHistory(log.items);
          setPages(Math.max(1, Math.ceil(log.pagination.total_items / 20)));
        }
      })
      .catch((e) => {
        if (active) setError(failure(e));
      });
    return () => {
      active = false;
    };
  }, [worker, id, page, revision]);
  async function open(kind: "access" | "roles") {
    setBusy(true);
    setNotice("");
    try {
      const [fresh, options] = await Promise.all([
        api.detail(id),
        kind === "roles" ? staffApi.roles() : Promise.resolve(roles),
      ]);
      setEditOptions(options);
      setAccount(fresh);
      if (fresh.account_status === "closed") return;
      select(
        options.filter((r) => fresh.roles.includes(r.code)).map((r) => r.code),
      );
      setReason("");
      setEditor(kind);
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  const restore = account?.account_status === "suspended";
  const accessLabel = restore
    ? ar
      ? "استعادة الوصول"
      : "Restore access"
    : worker
      ? ar
        ? "إيقاف الوصول"
        : "Suspend access"
      : ar
        ? "تعطيل الوصول"
        : "Deactivate access";
  async function save() {
    if (!account || busy) return;
    setBusy(true);
    setError("");
    try {
      if (editor === "roles")
        await staffApi.replaceRoles(id, selected, account.row_version);
      else await api.access(id, restore, reason.trim(), account.row_version);
      setEditor(undefined);
      setPage(1);
      reload((n) => n + 1);
      changed();
      if (self) window.dispatchEvent(new Event("admin-access-changed"));
      setNotice(ar ? "تم حفظ التغيير." : "Access updated.");
    } catch (e) {
      if (needsReconciliation(apiError(e))) {
        setNotice(
          failure(e) +
            (ar
              ? " راجع التفاصيل والسجل قبل المحاولة مجدداً."
              : " Review the latest details and history before trying again."),
        );
        setEditor(undefined);
        setPage(1);
        reload((n) => n + 1);
      } else setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="staff-directory-body tax-detail account-detail">
      <button className="text-link" onClick={back}>
        {ar ? "العودة إلى القائمة" : "Back to directory"}
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && !editor && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => reload((n) => n + 1)}>
            {ar ? "إعادة المحاولة" : "Retry"}
          </button>
        </p>
      )}
      {!account && !error && (
        <p role="status">{ar ? "جارٍ التحميل…" : "Loading account…"}</p>
      )}
      {account && (
        <>
          <h2>
            <bdi>
              {(ar ? account.full_name_ar : account.full_name_en) ||
                account.email}
            </bdi>
          </h2>
          <dl>
            {worker && account.full_name_en && (
              <div>
                <dt>{ar ? "الاسم بالإنجليزية" : "English name"}</dt>
                <dd lang="en">{account.full_name_en}</dd>
              </div>
            )}
            {worker && account.full_name_ar && (
              <div>
                <dt>{ar ? "الاسم بالعربية" : "Arabic name"}</dt>
                <dd lang="ar">{account.full_name_ar}</dd>
              </div>
            )}
            <div>
              <dt>{ar ? "البريد الإلكتروني" : "Email"}</dt>
              <dd>{account.email}</dd>
            </div>
            <div>
              <dt>{ar ? "الحالة" : "Account status"}</dt>
              <dd>{status(account.account_status)}</dd>
            </div>
            <div>
              <dt>{ar ? "الأدوار" : "Roles"}</dt>
              <dd>{roleNames(account.roles)}</dd>
            </div>
          </dl>
          {account.account_status !== "closed" && (
            <div className="account-actions">
              {!worker && (
                <button
                  disabled={busy || !roles.length}
                  onClick={() => open("roles")}
                >
                  {ar ? "تعديل الأدوار" : "Edit roles"}
                </button>
              )}
              <button disabled={busy} onClick={() => open("access")}>
                {accessLabel}
              </button>
            </div>
          )}
          <h3>{ar ? "سجل الوصول" : "Access history"}</h3>
          <table className="staff-table">
            <thead>
              <tr>
                {(ar
                  ? ["التغيير", "بواسطة", "الأدوار", "الحالة", "السبب"]
                  : ["Change", "Changed by", "Roles", "Status", "Reason"]
                ).map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.map((h, index) => (
                <tr key={index}>
                  <td>
                    {actions[h.action]?.[i] ||
                      (ar ? "تحديث الحساب" : "Account update")}
                    <br />
                    {new Date(h.occurred_at).toLocaleString(locale)}
                  </td>
                  <td>
                    {h.actor_email ||
                      (ar ? "مسؤول داخلي" : "Internal administrator")}
                  </td>
                  <td>
                    {roleNames(h.previous_roles)} → {roleNames(h.roles)}
                  </td>
                  <td>
                    {status(h.previous_status)} → {status(h.account_status)}
                  </td>
                  <td>{h.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!history.length && (
            <p>
              {ar ? "لا توجد تغييرات مسجلة." : "No access changes recorded."}
            </p>
          )}
          {pages > 1 && (
            <AdminPagination page={page} pages={pages} onChange={setPage} />
          )}
        </>
      )}
      {editor && (
        <Dialog
          open
          title={
            editor === "roles"
              ? ar
                ? "تعديل الأدوار"
                : "Edit roles"
              : accessLabel
          }
          onClose={() => {
            if (!busy) {
              setEditor(undefined);
              setError("");
            }
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {editor === "roles" ? (
              <fieldset>
                <legend>{ar ? "الأدوار الإدارية" : "Business roles"}</legend>
                {editOptions.map((r) => (
                  <label className="forms-check" key={r.code}>
                    <input
                      type="checkbox"
                      checked={selected.includes(r.code)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, r.code]
                            : selected.filter((c) => c !== r.code),
                        )
                      }
                    />
                    {ar ? r.name_ar : r.name_en}
                  </label>
                ))}
              </fieldset>
            ) : (
              <>
                <p>
                  {restore
                    ? ar
                      ? "سيحتاج المستخدم إلى تسجيل الدخول مجدداً."
                      : "The account holder will need to sign in again."
                    : ar
                      ? "سيتم تعطيل تسجيل الدخول وإنهاء الجلسات الحالية."
                      : "This disables sign-in and ends current sessions."}
                </p>
                <label>
                  {ar ? "السبب" : "Reason"}
                  <textarea
                    required
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button
              className="admin-create"
              disabled={
                busy || (editor === "roles" ? !selected.length : !reason.trim())
              }
            >
              {ar ? "حفظ" : "Save changes"}
            </button>
          </form>
        </Dialog>
      )}
    </section>
  );
}

import { AdminPagination } from "./AdminPagination";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Select } from "../../components/ui/Select";
import { Dialog } from "../../components/ui/primitives";
import { Search, Plus } from "lucide-react";
import { AccountDetail, statuses } from "./AccountDetail";
import { Link, useSearchParams } from "react-router-dom";
import {
  staffApi,
  accountApi,
  type RoleOption,
  type StaffRole,
  type StaffAccount,
} from "../../api/admin-staff.api";
import { apiError, refreshAccess } from "../../api/client";
import { guestPreview } from "../../app/guestPreview";
import { usePreferences } from "../../stores/preferences";
import { session, useSession } from "../../stores/session";
import { PASSWORD_MIN, PASSWORD_MAX } from "../../schemas/registration.schema";

const previewRoles: RoleOption[] = [
  { code: "super_admin", name_en: "Super Admin", name_ar: "المسؤول الأعلى" },
  {
    code: "profile_review_admin",
    name_en: "Profile Review Admin",
    name_ar: "مسؤول مراجعة الملفات",
  },
  {
    code: "operations_admin",
    name_en: "Operations Admin",
    name_ar: "مسؤول العمليات",
  },
  { code: "finance_admin", name_en: "Finance Admin", name_ar: "مسؤول المالية" },
  {
    code: "policy_compliance_admin",
    name_en: "Policy/Compliance Admin",
    name_ar: "مسؤول السياسات والامتثال",
  },
];

export function StaffAccess({
  worker = false,
  viewer = "",
}: {
  worker?: boolean;
  viewer?: string;
}) {
  const auth = useSession();
  const preview = guestPreview && auth.kind === "anonymous";
  return (
    <StaffForm
      key={preview ? "preview" : auth.kind}
      preview={preview}
      worker={worker}
      viewer={viewer}
    />
  );
}

function StaffForm({
  preview,
  worker,
  viewer,
}: {
  preview: boolean;
  worker: boolean;
  viewer: string;
}) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const roleOptions = useRef<RoleOption[] | undefined>(undefined);
  const [roles, setRoles] = useState<RoleOption[]>(preview ? previewRoles : []);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(!preview);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [created, setCreated] = useState<{
    email: string;
    roles: StaffRole[];
  } | null>(null);
  const [accounts, setAccounts] = useState<
    (Pick<StaffAccount, "id" | "email" | "roles"> & Partial<StaffAccount>)[]
  >(() =>
    preview
      ? [
          "operations.lead",
          "finance.team",
          "profile.review",
          "policy.office",
          "staff.admin",
          "events.operations",
        ].map((alias, index) => ({
          id: `preview-${index}`,
          email: `${alias}@example.test`,
          roles: [
            (
              [
                "operations_admin",
                "finance_admin",
                "profile_review_admin",
                "policy_compliance_admin",
                "super_admin",
                "operations_admin",
              ] as const
            )[index],
          ],
        }))
      : [],
  );
  const [selectedRoles, setSelectedRoles] = useState<StaffRole[]>([]);
  const [total, setTotal] = useState(0);
  const [params, setParams] = useSearchParams();
  const detailId = params.get("account");
  const [role, setRole] = useState("");
  const [state, setState] = useState("");
  const [feedback, setFeedback] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(5);

  useEffect(() => {
    if (preview) return;
    let active = true;
    setAccounts([]);
    setTotal(0);
    setLoading(true);
    setStatus(null);
    async function loadRoles() {
      if (session.get().kind === "anonymous") await refreshAccess();
      return Promise.all([
        worker ? [] : (roleOptions.current ?? staffApi.roles()),
        accountApi(worker).list(query, page, size, state, role),
      ]);
    }
    void loadRoles()
      .then(([options, directory]) => {
        if (active) {
          roleOptions.current = options.length ? options : undefined;
          setRoles(options);
          setAccounts(directory.items);
          setTotal(directory.pagination.total_items);
          setPage((n) =>
            Math.min(
              n,
              Math.max(1, Math.ceil(directory.pagination.total_items / size)),
            ),
          );
        }
      })
      .catch((error) => {
        if (active) setStatus(apiError(error).status);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [preview, attempt, query, page, size, worker, state, role]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!selectedRoles.length) return;
    const email = String(data.get("email")).trim();
    setStatus(null);
    setCreated(null);
    setFeedback("");
    setFields({});
    sending.current = true;
    setBusy(true);
    try {
      const normalized = email.toLowerCase();
      if (preview && accounts.some((account) => account.email === normalized)) {
        setStatus(409);
        return;
      }
      const account = preview
        ? { id: crypto.randomUUID(), email: normalized, roles: selectedRoles }
        : await staffApi.create(
            email,
            String(data.get("password")),
            selectedRoles,
          );
      if (!mounted.current) return;
      if (preview) setAccounts((previous) => [account, ...previous]);
      else setAttempt((n) => n + 1);
      setCreated(account);
      setQuery("");
      setPage(1);
      setOpen(false);
      form.reset();
    } catch (error) {
      if (!mounted.current) return;
      const problem = apiError(error);
      setStatus(problem.status);
      setFields({
        ...problem.fields,
        ...(problem.code === "password_policy_error"
          ? {
              password:
                problem.safeMessage ||
                (ar
                  ? "كلمة المرور غير مقبولة"
                  : "Password does not meet policy"),
            }
          : {}),
      });
      setFeedback(
        problem.safeMessage ||
          (problem.status === 409 && problem.code !== "registration_conflict"
            ? ar
              ? "راجع الأدوار المتاحة."
              : "Review the available business roles."
            : ""),
      );
      if (problem.status === 409 && problem.code !== "registration_conflict") {
        roleOptions.current = undefined;
        setRoles([]);
        setSelectedRoles([]);
        setAttempt((n) => n + 1);
      }
      if (!problem.status || problem.status >= 500) {
        const intendedRoles = selectedRoles.slice().sort().join(",");
        try {
          const result = await staffApi.list(email, 1, 100);
          if (!mounted.current) return;
          const match = result.items.find(
            (row) => row.email.toLowerCase() === email.toLowerCase(),
          );
          if (match && match.roles.slice().sort().join(",") === intendedRoles) {
            setOpen(false);
            setQuery(email);
            setPage(1);
            setRole("");
            setState("");
            setParams({ account: match.id });
            setAttempt((n) => n + 1);
            return;
          }
        } catch {
          /* The directory below offers a fresh search and retry. */
        }
        setOpen(false);
        setQuery(email);
        setRole("");
        setState("");
        setPage(1);
        setAttempt((n) => n + 1);
        setFeedback(
          ar
            ? "تحقق من البريد والأدوار في القائمة قبل إعادة المحاولة."
            : "Check the exact email and selected roles in the directory before retrying creation.",
        );
      }
      if (problem.status === 403 || problem.status === 401) {
        setRoles([]);
        setAccounts([]);
        setOpen(false);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const roleName = (option?: RoleOption) =>
    ar ? option?.name_ar : option?.name_en;
  const notice =
    status === 409
      ? ar
        ? "البريد الإلكتروني مستخدم بالفعل."
        : "This email address is already in use."
      : status === 403
        ? ar
          ? "ليس لديك صلاحية إنشاء حسابات الإدارة."
          : "Your account cannot provision administrators."
        : status === 401
          ? ar
            ? "سجّل الدخول بحساب المسؤول الأعلى."
            : "Sign in with your Super Admin account."
          : status === 422
            ? ar
              ? "تحقق من البريد وكلمة المرور والدور."
              : "Check the email, initial password and role."
            : ar
              ? "تعذّر إكمال الطلب. تحقق من الاتصال وحاول مجدداً."
              : "The request could not be completed. Check your connection and try again.";

  const displayRoles = (codes: string[]) =>
    roles
      .filter((r) => codes.includes(r.code))
      .map((r) => roleName(r))
      .join(ar ? "، " : ", ");
  const term = query.trim().toLocaleLowerCase();
  const matches = !preview
    ? accounts
    : accounts.filter(
        (account) =>
          account.email.toLowerCase().includes(term) &&
          (!role || account.roles.includes(role)) &&
          (!state || state === "active"),
      );
  const start = (page - 1) * size;
  const count = preview ? matches.length : total;
  const pages = Math.max(1, Math.ceil(count / size));
  const createLabel = ar ? "إنشاء حساب إداري" : "Create admin";
  const errorNotice = status !== null && (
    <p role="alert">
      {feedback || notice}{" "}
      {status === 401 && (
        <Link to="/login">{ar ? "تسجيل الدخول" : "Sign in"}</Link>
      )}
    </p>
  );

  if (detailId && !preview)
    return (
      <AccountDetail
        key={detailId}
        id={detailId}
        worker={worker}
        self={viewer === detailId}
        roles={roles}
        back={() => setParams({})}
        changed={() => setAttempt((n) => n + 1)}
      />
    );
  return (
    <section className="admin-staff">
      <div className="staff-tools">
        <label className="staff-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            maxLength={150}
            aria-label={
              worker
                ? ar
                  ? "بحث عن عامل"
                  : "Search workers"
                : ar
                  ? "بحث عن مسؤول"
                  : "Search admins"
            }
            placeholder={
              worker
                ? ar
                  ? "البحث بالاسم أو البريد"
                  : "Search by name or email"
                : ar
                  ? "البحث بالبريد الإلكتروني"
                  : "Search by email"
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
        {!worker && (
          <Select
            label={ar ? "الدور" : "Role"}
            hideLabel
            value={role}
            onValueChange={(v) => {
              setRole(v);
              setPage(1);
            }}
          >
            <option value="">{ar ? "جميع الأدوار" : "All roles"}</option>
            {roles.map((r) => (
              <option key={r.code} value={r.code}>
                {roleName(r)}
              </option>
            ))}
          </Select>
        )}
        <Select
          label={ar ? "الحالة" : "Status"}
          hideLabel
          value={state}
          onValueChange={(v) => {
            setState(v);
            setPage(1);
          }}
        >
          <option value="">{ar ? "كل الحالات" : "All statuses"}</option>
          {Object.entries(statuses).map(([k, v]) => (
            <option key={k} value={k}>
              {v[ar ? 1 : 0]}
            </option>
          ))}
        </Select>
        {!worker && (
          <button
            type="button"
            className="admin-create"
            disabled={!roles.length || loading || !!status}
            onClick={() => {
              setStatus(null);
              setFeedback("");
              setFields({});
              setSelectedRoles([]);
              setOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {createLabel}
          </button>
        )}
      </div>
      <div className="staff-directory-body">
        <table className="staff-table">
          <thead>
            <tr>
              <th scope="col">
                {worker
                  ? ar
                    ? "بريد العامل"
                    : "Worker email"
                  : ar
                    ? "البريد الإلكتروني"
                    : "Staff email"}
              </th>
              <th scope="col">
                {worker
                  ? ar
                    ? "الاسم"
                    : "Name"
                  : ar
                    ? "الدور الإداري"
                    : "Business role"}
              </th>
              <th>{ar ? "الحالة" : "Status"}</th>
            </tr>
          </thead>
          <tbody>
            {(preview ? matches.slice(start, start + size) : matches).map(
              (account) => (
                <tr key={account.id}>
                  <td>
                    <bdi>
                      {preview ? (
                        account.email
                      ) : (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => {
                            setParams({ account: account.id });
                          }}
                        >
                          {account.email}
                        </button>
                      )}
                    </bdi>
                  </td>
                  <td>
                    {worker
                      ? (ar ? account.full_name_ar : account.full_name_en) ||
                        account.full_name_en ||
                        account.full_name_ar ||
                        "—"
                      : displayRoles(account.roles)}
                  </td>
                  <td>
                    {statuses[account.account_status || "active"]?.[ar ? 1 : 0]}
                  </td>
                </tr>
              ),
            )}
            {!loading && status === null && !matches.length && (
              <tr>
                <td colSpan={3}>
                  {term
                    ? ar
                      ? "لا توجد نتائج مطابقة."
                      : "No matching accounts."
                    : ar
                      ? "لا توجد حسابات لعرضها."
                      : "No accounts to display."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {loading && (
          <p role="status">
            {worker
              ? ar
                ? "جارٍ تحميل العاملين…"
                : "Loading workers…"
              : ar
                ? "جارٍ تحميل الموظفين…"
                : "Loading staff…"}
          </p>
        )}
        {!open &&
          (errorNotice || (feedback && <p role="status">{feedback}</p>))}
        {!loading &&
          ((!worker && !roles.length) || (status !== null && !open)) && (
            <>
              {status === null && (
                <p>
                  {ar
                    ? "لا توجد أدوار متاحة."
                    : "No business roles are available."}
                </p>
              )}
              <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                {ar ? "إعادة المحاولة" : "Retry"}
              </button>
            </>
          )}
        {open && (
          <Dialog
            open
            onClose={() => {
              if (!busy) {
                setOpen(false);
                setStatus(null);
              }
            }}
            title={ar ? "إنشاء حساب إداري" : "Create an admin account"}
          >
            <p>
              {preview
                ? ar
                  ? "استخدم بيانات تجريبية فقط."
                  : "Use sample credentials for this preview."
                : ar
                  ? "شارك بيانات الدخول مباشرة مع الموظف."
                  : "Share the initial credentials directly with the staff member."}
            </p>
            {errorNotice}
            <form onSubmit={submit}>
              <label>
                {ar ? "البريد الإلكتروني" : "Staff email"}
                <input
                  required
                  type="email"
                  name="email"
                  dir="ltr"
                  autoComplete="off"
                />
              </label>
              {fields.email && <p role="alert">{fields.email}</p>}
              <fieldset>
                <legend>{ar ? "الأدوار الإدارية" : "Business roles"}</legend>
                {roles.map((option) => (
                  <label key={option.code} className="forms-check">
                    <input
                      type="checkbox"
                      checked={selectedRoles.includes(option.code)}
                      onChange={(e) =>
                        setSelectedRoles(
                          e.target.checked
                            ? [...selectedRoles, option.code]
                            : selectedRoles.filter((r) => r !== option.code),
                        )
                      }
                    />
                    {roleName(option)}
                  </label>
                ))}
              </fieldset>
              {fields.roles && <p role="alert">{fields.roles}</p>}
              <label>
                {ar ? "كلمة المرور الأولية" : "Initial password"}
                <input
                  required
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN}
                  maxLength={PASSWORD_MAX}
                />
              </label>
              {fields.password && <p role="alert">{fields.password}</p>}
              <button
                className="admin-create"
                disabled={busy || !selectedRoles.length}
              >
                {preview
                  ? ar
                    ? "جرّب إنشاء الحساب"
                    : "Preview creation"
                  : ar
                    ? "إنشاء الحساب"
                    : "Create account"}
              </button>
            </form>
          </Dialog>
        )}
        {created && (
          <p role="status">
            {preview
              ? ar
                ? "تمت المعاينة"
                : "Preview complete"
              : ar
                ? "تم إنشاء الحساب"
                : "Account created"}{" "}
            · <bdi>{created.email}</bdi> · {displayRoles(created.roles)}
          </p>
        )}
      </div>
      <footer className="staff-pagination">
        <div className="staff-page-summary">
          <span aria-live="polite">
            {ar ? "عرض" : "Showing"} {count ? start + 1 : 0}–
            {Math.min(start + size, count)} {ar ? "من" : "of"} {count}
          </span>
          <Select
            label={ar ? "عدد الصفوف لكل صفحة" : "Rows per page"}
            hideLabel
            value={String(size)}
            onValueChange={(value) => {
              setSize(Number(value));
              setPage(1);
            }}
          >
            {[5, 10, 25, 50].map((count) => (
              <option key={count} value={String(count)}>
                {count.toLocaleString(locale)}
              </option>
            ))}
          </Select>
        </div>
        <AdminPagination page={page} pages={pages} onChange={setPage} />
      </footer>
    </section>
  );
}

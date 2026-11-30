import { useEffect, useRef, useState, type FormEvent } from "react";
import { Select } from "../../components/ui/Select";
import { Dialog } from "../../components/ui/primitives";
import { Search, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import {
  staffApi,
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

export function StaffAccess() {
  const auth = useSession();
  const preview = guestPreview && auth.kind === "anonymous";
  return <StaffForm key={preview ? "preview" : auth.kind} preview={preview} />;
}

function StaffForm({ preview }: { preview: boolean }) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const roleOptions = useRef<RoleOption[] | undefined>(undefined);
  const [roles, setRoles] = useState<RoleOption[]>(preview ? previewRoles : []);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(!preview);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [created, setCreated] = useState<{
    email: string;
    roles: StaffRole[];
  } | null>(null);
  const [accounts, setAccounts] = useState<
    Pick<StaffAccount, "id" | "email" | "roles">[]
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
  const [detail, setDetail] = useState<StaffAccount>();
  const [detailId, setDetailId] = useState("");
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
        roleOptions.current ?? staffApi.roles(),
        staffApi.list(query, page, size),
      ]);
    }
    void loadRoles()
      .then(([options, directory]) => {
        if (active) {
          roleOptions.current = options;
          setRoles(options);
          setAccounts(directory.items);
          setTotal(directory.pagination.total_items);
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
  }, [preview, attempt, query, page, size]);
  useEffect(() => {
    if (!detailId) return;
    let active = true;
    void staffApi
      .detail(detailId)
      .then((row) => {
        if (active) setDetail(row);
      })
      .catch((e) => {
        if (active) {
          setStatus(apiError(e).status);
          setDetailId("");
        }
      });
    return () => {
      active = false;
    };
  }, [detailId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!selectedRoles.length) return;
    const email = String(data.get("email")).trim();
    setStatus(null);
    setCreated(null);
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
      if (preview) setAccounts((previous) => [account, ...previous]);
      else setAttempt((n) => n + 1);
      setCreated(account);
      setQuery("");
      setPage(1);
      setOpen(false);
      form.reset();
    } catch (error) {
      const problem = apiError(error);
      setStatus(problem.status);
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
    : accounts.filter((account) =>
        [account.email, displayRoles(account.roles)].some((value) =>
          value.toLocaleLowerCase().includes(term),
        ),
      );
  const start = (page - 1) * size;
  const count = preview ? matches.length : total;
  const pages = Math.max(1, Math.ceil(count / size));
  const createLabel = ar ? "إنشاء حساب إداري" : "Create admin";
  const errorNotice = status !== null && (
    <p role="alert">
      {notice}{" "}
      {status === 401 && (
        <Link to="/login">{ar ? "تسجيل الدخول" : "Sign in"}</Link>
      )}
    </p>
  );

  return (
    <section className="admin-staff">
      <div className="staff-tools">
        <label className="staff-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label={ar ? "بحث عن مسؤول" : "Search admins"}
            placeholder={ar ? "البحث بالبريد الإلكتروني" : "Search by email"}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <button
          type="button"
          className="admin-create"
          disabled={!roles.length || loading}
          onClick={() => {
            setStatus(null);
            setSelectedRoles([]);
            setOpen(true);
          }}
        >
          <Plus size={16} aria-hidden="true" />
          {createLabel}
        </button>
      </div>
      <div className="staff-directory-body">
        <table className="staff-table">
          <thead>
            <tr>
              <th scope="col">{ar ? "البريد الإلكتروني" : "Staff email"}</th>
              <th scope="col">{ar ? "الدور الإداري" : "Business role"}</th>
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
                            setDetail(undefined);
                            setDetailId(account.id);
                          }}
                        >
                          {account.email}
                        </button>
                      )}
                    </bdi>
                  </td>
                  <td>{displayRoles(account.roles)}</td>
                </tr>
              ),
            )}
            {!loading && status === null && !matches.length && (
              <tr>
                <td colSpan={2}>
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
        {detailId && (
          <Dialog
            open
            title={ar ? "تفاصيل الموظف" : "Staff details"}
            onClose={() => {
              setDetailId("");
              setDetail(undefined);
            }}
          >
            {detail ? (
              <dl>
                <dt>{ar ? "البريد الإلكتروني" : "Email"}</dt>
                <dd>{detail.email}</dd>
                <dt>{ar ? "الأدوار" : "Roles"}</dt>
                <dd>{displayRoles(detail.roles)}</dd>
                <dt>{ar ? "الحالة" : "Status"}</dt>
                <dd>
                  {detail.account_status === "active"
                    ? ar
                      ? "نشط"
                      : "Active"
                    : detail.account_status === "suspended"
                      ? ar
                        ? "موقوف"
                        : "Suspended"
                      : detail.account_status}
                </dd>
              </dl>
            ) : (
              <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
            )}
          </Dialog>
        )}
        {loading && (
          <p role="status">{ar ? "جارٍ تحميل الموظفين…" : "Loading staff…"}</p>
        )}
        {!open && errorNotice}
        {!loading && (!roles.length || (status !== null && !open)) && (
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
        <nav aria-label={ar ? "صفحات الحسابات" : "Staff directory pages"}>
          <button
            aria-label={ar ? "السابق" : "Previous page"}
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {Array.from(
            { length: Math.min(5, pages) },
            (_, index) => Math.max(1, Math.min(page - 2, pages - 4)) + index,
          ).map((number) => (
            <button
              type="button"
              key={number}
              onClick={() => setPage(number)}
              aria-label={ar ? `الصفحة ${number}` : `Page ${number}`}
              aria-current={page === number ? "page" : undefined}
            >
              {number.toLocaleString(locale)}
            </button>
          ))}
          <button
            aria-label={ar ? "التالي" : "Next page"}
            disabled={page === pages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      </footer>
    </section>
  );
}

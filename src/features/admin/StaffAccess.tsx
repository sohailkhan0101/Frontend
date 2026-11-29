import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { staffApi, type RoleOption, type StaffRole } from "../../api/admin-staff.api";
import { apiError, refreshAccess } from "../../api/client";
import { guestPreview } from "../../app/guestPreview";
import { usePreferences } from "../../stores/preferences";
import { session, useSession } from "../../stores/session";
import { PASSWORD_MIN, PASSWORD_MAX } from "../../schemas/registration.schema";

const previewRoles: RoleOption[] = [
  { code: "super_admin", name_en: "Super Admin", name_ar: "المسؤول الأعلى" },
  { code: "profile_review_admin", name_en: "Profile Review Admin", name_ar: "مسؤول مراجعة الملفات" },
  { code: "operations_admin", name_en: "Operations Admin", name_ar: "مسؤول العمليات" },
  { code: "finance_admin", name_en: "Finance Admin", name_ar: "مسؤول المالية" },
  { code: "policy_compliance_admin", name_en: "Policy/Compliance Admin", name_ar: "مسؤول السياسات والامتثال" },
];

export function StaffAccess() {
  const auth = useSession();
  const preview = guestPreview && auth.kind === "anonymous";
  return <StaffForm key={preview ? "preview" : auth.kind} preview={preview} />;
}

function StaffForm({ preview }: { preview: boolean }) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const [roles, setRoles] = useState<RoleOption[]>(preview ? previewRoles : []);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(!preview);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [created, setCreated] = useState<{ email: string; role: StaffRole } | null>(null);
  const previewEmails = useRef(new Set<string>());

  useEffect(() => {
    if (preview) return;
    let active = true;
    setLoading(true);
    setStatus(null);
    async function loadRoles() {
      if (session.get().kind === "anonymous") await refreshAccess();
      return staffApi.roles();
    }
    void loadRoles().then(options => {
      if (active) setRoles(options);
    }).catch(error => {
      if (active) setStatus(apiError(error).status);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [preview, attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const selected = roles.find(option => option.code === data.get("role"));
    if (!selected) return;
    const email = String(data.get("email")).trim();
    setStatus(null);
    setCreated(null);
    sending.current = true;
    setBusy(true);
    try {
      if (preview) {
        const normalized = email.toLowerCase();
        if (previewEmails.current.has(normalized)) { setStatus(409); return; }
        previewEmails.current.add(normalized);
        setCreated({ email: normalized, role: selected.code });
      } else {
        setCreated(await staffApi.create(email, String(data.get("password")), selected.code));
      }
      form.reset();
    } catch (error) {
      const problem = apiError(error);
      setStatus(problem.status);
      if (problem.status === 403 || problem.status === 401) setRoles([]);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const roleName = (option?: RoleOption) => ar ? option?.name_ar : option?.name_en;
  const notice = status === 409 ? (ar ? "البريد الإلكتروني مستخدم بالفعل." : "This email address is already in use.")
    : status === 403 ? (ar ? "ليس لديك صلاحية إنشاء حسابات الإدارة." : "Your account cannot provision administrators.")
    : status === 401 ? (ar ? "سجّل الدخول بحساب المسؤول الأعلى." : "Sign in with your Super Admin account.")
    : status === 422 ? (ar ? "تحقق من البريد وكلمة المرور والدور." : "Check the email, initial password and role.")
    : (ar ? "تعذّر إكمال الطلب. تحقق من الاتصال وحاول مجدداً." : "The request could not be completed. Check your connection and try again.");

  return <section className="admin-staff">
    <h2>{ar ? "إنشاء حساب إداري" : "Create an admin account"}</h2>
    <p>{preview ? (ar ? "معاينة تفاعلية باستخدام بيانات تجريبية فقط. لن يُنشأ حساب فعلي." : "Interactive preview. Use sample credentials. Submissions stay in this view.")
      : (ar ? "شارك بيانات الدخول الأولية مباشرة مع الموظف." : "Share the initial credentials directly with the staff member.")}</p>
    {loading && <p role="status">{ar ? "جارٍ تحميل الأدوار…" : "Loading available roles…"}</p>}
    {status !== null && <p role="alert">{notice} {status === 401 && <Link to="/login">{ar ? "تسجيل الدخول" : "Sign in"}</Link>}</p>}
    {!loading && !roles.length && <>
      {status === null && <p>{ar ? "لا توجد أدوار متاحة." : "No business roles are available."}</p>}
      <button type="button" onClick={() => setAttempt(n => n + 1)}>{ar ? "تحديث الأدوار" : "Reload roles"}</button>
    </>}
    {roles.length > 0 && <form onSubmit={submit}>
      <label>{ar ? "البريد الإلكتروني" : "Staff email"}<input required type="email" name="email" dir="ltr" autoComplete="off" /></label>
      <label>{ar ? "الدور الإداري" : "Business role"}<select required name="role" defaultValue="">
        <option value="" disabled>{ar ? "اختر دوراً" : "Select a role"}</option>
        {roles.map(option => <option key={option.code} value={option.code}>{roleName(option)}</option>)}
      </select></label>
      <label>{ar ? "كلمة المرور الأولية" : "Initial password"}<input required type="password" name="password" autoComplete="new-password" minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} /></label>
      <button className="admin-create" disabled={busy}>{preview ? (ar ? "جرّب إنشاء الحساب" : "Preview creation") : (ar ? "إنشاء الحساب" : "Create account")}</button>
    </form>}
    {created && <p role="status">{preview ? (ar ? "تمت المعاينة" : "Preview complete") : (ar ? "تم إنشاء الحساب" : "Account created")} · <bdi>{created.email}</bdi> · {roleName(roles.find(option => option.code === created.role))}</p>}
  </section>;
}

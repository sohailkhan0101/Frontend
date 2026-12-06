import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Settings, UserRound } from "lucide-react";
import { loginApi } from "../api/login.api";
import { workerApi } from "../api/worker.api";
import { session } from "../stores/session";
import { usePreferences } from "../stores/preferences";
import { Button, Dialog } from "../components/ui/primitives";
import { Portrait, previewPhoto } from "../features/profile/ProfilePhoto";
import { ProviderButtons } from "../features/auth/OAuth";

export function AccountMenu({ preview }: { preview: boolean }) {
  const { t, locale, setLocale } = usePreferences();
  const navigate = useNavigate();
  const query = useQueryClient();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (preview) return;
    let active = true;
    void workerApi
      .get()
      .then((worker) => {
        if (active && worker)
          setPhoto(
            localStorage.getItem("matloob:profile-photo:" + worker.id) || "",
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [preview]);
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  async function logout() {
    setBusy(true);
    try {
      if (!preview) {
        await loginApi.logout();
        session.clear();
        query.clear();
      }
      navigate(preview ? "/jobs-signed-out" : "/jobs", {
        replace: true,
      });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="worker-account"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="worker-avatar"
        ref={trigger}
        aria-label={t("accountMenu")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Portrait value={preview ? previewPhoto.value : photo} />
      </button>
      {open && (
        <div className="worker-account-list">
          <Link to="/notifications">{locale==="ar"?"الإشعارات":"Notifications"}</Link>
          <Link to="/my-policies">{locale==="ar"?"السياسات والخيارات":"Policies and choices"}</Link>
          <Link to="/privacy-requests">{locale==="ar"?"طلبات الخصوصية":"My privacy requests"}</Link>
          <Link to="/assignments">{locale==="ar"?"تكليفاتي":"My assignments"}</Link>
          <Link to="/applications">{locale==="ar"?"طلباتي":"My applications"}</Link>
          <Link to={preview ? "/profile" : "/profile"}>
            <UserRound />
            {t("myProfile")}
          </Link>
          <button
            onClick={() => {
              setOpen(false);
              trigger.current?.focus();
              setSettings(true);
            }}
          >
            <Settings />
            {t("settings")}
          </button>
          <button disabled={busy} onClick={() => void logout()}>
            <LogOut />
            {t("signOut")}
          </button>
          {failed && <p role="alert">{t("logoutFailure")}</p>}
        </div>
      )}
      <Dialog
        open={settings}
        onClose={() => setSettings(false)}
        title={t("settings")}
      >
        <div className="form-stack">
          <label>
            {t("language")}{" "}
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value === "ar" ? "ar" : "en")}
            >
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </label>
          {!preview && (
            <>
              <Link to="/change-password" onClick={() => setSettings(false)}>{t("changeKnownPassword")}</Link>
              <h3>{t("connectAccount")}</h3>
              <ProviderButtons link />
            </>
          )}
          <Button onClick={() => setSettings(false)}>{t("close")}</Button>
        </div>
      </Dialog>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { authApi } from "../../api/auth.api";
import { ApiError, apiError, refreshAccess } from "../../api/client";
import { session, useSession } from "../../stores/session";
import type { Contacts, Progress, Verification } from "../../types/auth";
import { usePreferences } from "../../stores/preferences";
import type { Locale } from "../../i18n/messages";

type ContactState = Pick<
  Contacts,
  | "email"
  | "phone_e164"
  | "email_verified"
  | "phone_verified"
  | "verification_complete"
>;
export function useRegistration() {
  const auth = useSession();
  const { locale } = usePreferences();
  const [contacts, setContacts] = useState<ContactState | null>(null);
  const [page, setPage] = useState<"email" | "phone">("email");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [ready, setReady] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [phoneSent, setPhoneSent] = useState(false);
  const [sent, setSent] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [retryDeadline, setRetryDeadline] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [codeRevision, setCodeRevision] = useState(0);
  const lock = useRef(false);
  const mutation = useMutation({
    mutationFn: (operation: () => Promise<void>) => operation(),
    retry: false,
    gcTime: 0,
  });
  const seconds = Math.max(0, Math.ceil((deadline - clock) / 1000));
  const retrySeconds = Math.max(0, Math.ceil((retryDeadline - clock) / 1000));
  const expired = !!contacts && auth.kind === "anonymous";

  useEffect(() => {
    const tick = () => {
      setClock(Date.now());
      const state = session.get();
      if (state.kind === "registration" && state.expiresAt <= Date.now())
        session.clear();
    };
    const timer = setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (session.get().kind === "anonymous") {
          try {
            await refreshAccess();
          } catch (problem) {
            const failure = apiError(problem);
            if (active && failure.status !== 401) setError(failure);
            return;
          }
        }
        const state = session.get();
        if (state.kind === "anonymous") return;
        const saved = await authApi.progress(state.kind);
        if (!active) return;
        setContacts(saved);
        setProgress(saved);
        setPage(saved.email_verified ? "phone" : "email");
        if (
          state.kind === "registration" &&
          saved.email_verified &&
          saved.phone_e164 &&
          !saved.phone_verified
        ) {
          await requestPhone();
        }
        if (state.kind === "access") {
          const user = await authApi.me();
          if (!active) return;
          setReady(saved.verification_complete && !user.must_change_password);
          if (user.must_change_password)
            setError(new ApiError("change_password_required"));
        }
      } catch (problem) {
        if (active) setError(apiError(problem));
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function cooldown(value = 60) {
    setDeadline(Date.now() + Math.max(0, value) * 1000);
    setClock(Date.now());
  }
  function applyFlags(flags: Verification) {
    setContacts((saved) => (saved ? { ...saved, ...flags } : saved));
    setCodeRevision((v) => v + 1);
  }
  async function reconcile() {
    const state = session.get();
    if (state.kind === "anonymous") return;
    const saved = await authApi.progress(state.kind);
    setContacts(saved);
    setProgress(saved);
    setUncertain(false);
    if (!saved.email_verified) setPage("email");
    setCodeRevision((v) => v + 1);
    return saved;
  }
  async function run(operation: () => Promise<void>) {
    if (lock.current || retryDeadline > Date.now()) return;
    lock.current = true;
    setError(null);
    try {
      await mutation.mutateAsync(operation);
    } catch (problem) {
      const failure = apiError(problem);
      setError(failure);
      if (failure.status === 429) {
        const until = Date.now() + Math.max(60, failure.retryAfter) * 1000;
        setRetryDeadline(until);
        setDeadline((previous) => Math.max(previous, until));
      }
    } finally {
      lock.current = false;
      mutation.reset();
    }
  }
  async function requestPhone() {
    setPhoneSent(false);
    try {
      const result = await authApi.requestPhone();
      setPhoneSent(true);
      cooldown(result.resend_after ?? 60);
      setCodeRevision((v) => v + 1);
    } catch (error) {
      const failure = apiError(error);
      if (failure.status === 429) {
        // A previous dispatch can still be verified while resend is rate limited.
        setPhoneSent(true);
        cooldown(failure.retryAfter);
      }
      throw error;
    }
  }
  async function requestEmail() {
    await authApi.setPreferredLocale(locale);
    const result = await authApi.requestEmail();
    setSent(true);
    cooldown(result.resend_after ?? 60);
    setCodeRevision((v) => v + 1);
  }
  async function finish() {
    if (uncertain) throw new ApiError("contact_state_uncertain");
    const expectedEmail = contacts?.email;
    if (session.get().kind === "registration") {
      try {
        const result = await authApi.exchange();
        session.set("access", result.access_token, result.expires_in);
      } catch (problem) {
        const failure = apiError(problem);
        // A committed exchange may lose its response. Only the same account's
        // refreshed cookie may recover it; never retry OTP or register here.
        if (failure.status === 401 || failure.status === 0) {
          try {
            await refreshAccess();
            const user = await authApi.me();
            if (user.email !== expectedEmail) {
              session.clear();
              throw failure;
            }
          } catch {
            throw failure;
          }
        } else throw failure;
      }
    }
    const user = await authApi.me();
    const saved = await reconcile();
    if (user.must_change_password)
      throw new ApiError("change_password_required");
    if (!saved?.verification_complete)
      throw new ApiError("verification_required");
    setReady(true);
  }
  return {
    contacts,
    page,
    ready,
    progress,
    initializing,
    error,
    sent,
    phoneSent,
    resendPhone: () => run(requestPhone),
    seconds,
    retrySeconds,
    expired,
    uncertain,
    hasSession: auth.kind !== "anonymous",
    busy: mutation.isPending,
    codeRevision,
    clearError: () => setError(null),
    create: (
      values: { email: string; password: string; preferred_locale: Locale },
      clearPassword: () => void,
    ) =>
      run(async () => {
        if (session.get().kind !== "anonymous" || contacts) return;
        await authApi.setPreferredLocale(values.preferred_locale);
        const registered = await authApi.register({
          email: values.email,
          password: values.password,
        });
        session.set(
          "registration",
          registered.registration_token,
          registered.expires_in,
        );
        setContacts({
          ...registered,
          email_verified: false,
          phone_verified: false,
        });
        setPage("email");
        clearPassword();
        try {
          sessionStorage.removeItem("matloob.registration.email");
        } catch {
          /* storage unavailable */
        }
        await requestEmail();
      }),
    resendEmail: () =>
      run(async () => {
        if (uncertain || contacts?.email_verified) return;
        if (deadline > Date.now()) return;
        await requestEmail();
      }),
    verifyEmail: (code: string) =>
      run(async () => {
        if (uncertain || contacts?.email_verified) return;
        try {
          const flags = await authApi.verifyEmail(code);
          applyFlags(flags);
          if (flags.email_verified) {
            setPage("phone");
            setError(null);
          }
        } catch (problem) {
          try {
            const saved = await reconcile();
            if (saved?.email_verified) {
              setPage("phone");
              setError(null);
              return;
            }
          } catch {
            setUncertain(true);
          }
          throw problem;
        }
      }),
    changeEmail: (email: string) =>
      run(async () => {
        if (uncertain || session.get().kind !== "registration") return;
        if (email === contacts?.email) return;
        try {
          const result = await authApi.changeEmail(email);
          setContacts(result);
          setSent(true);
          cooldown();
          setCodeRevision((v) => v + 1);
        } catch (problem) {
          // save_contacts commits before sending mail. A failure can still have
          // saved the new address, so recover it through the permitted progress read.
          setSent(false);
          try {
            await reconcile();
          } catch {
            setUncertain(true);
          }
          throw problem;
        }
      }),
    continueEmail: () => {
      if (!lock.current && !uncertain && contacts?.email_verified) {
        setPage("phone");
        setError(null);
      }
    },
    savePhone: (phone: string) =>
      run(async () => {
        if (!contacts?.email_verified || uncertain || contacts.phone_verified)
          return;
        if (contacts?.phone_e164 === phone) return;
        try {
          setPhoneSent(false);
          const result = contacts?.phone_e164
            ? await authApi.changePhone(phone)
            : await authApi.savePhone(phone);
          setContacts(result);
          setPhoneSent(false);
          setCodeRevision((v) => v + 1);
          if (!result.email_verified) {
            setPage("email");
            setSent(!result.email_otp_required);
            return;
          }
        } catch (problem) {
          try {
            await reconcile();
          } catch {
            setUncertain(true);
          }
          throw problem;
        }
        await requestPhone();
      }),
    verifyPhone: (code: string) =>
      run(async () => {
        if (
          !contacts?.email_verified ||
          !contacts.phone_e164 ||
          !phoneSent ||
          contacts.phone_verified ||
          uncertain
        )
          return;
        let complete = false;
        try {
          const flags = await authApi.verifyPhone(code);
          applyFlags(flags);
          complete = flags.verification_complete;
        } catch (problem) {
          const failure = apiError(problem);
          try {
            complete = !!(await reconcile())?.verification_complete;
          } catch {
            setUncertain(true);
          }
          if (!complete) throw failure;
        }
        if (complete) await finish();
      }),
    finish: () => run(finish),
    reload: () =>
      run(async () => {
        await reconcile();
      }),
  };
}

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiError } from "../../api/client";
import { session } from "../../stores/session";
import { useDiscoveryText } from "../jobs/discoveryUi";

const arabic: Record<string, string> = {
  cash:"نقدي", bank_transfer:"تحويل بنكي", other:"أخرى", recorded:"مسجلة", voided:"ملغاة", approved:"معتمد",
  assigned: "مؤكد", pending_confirmation: "بانتظار التأكيد", published: "منشور", draft:"مسودة", archived:"مؤرشف", active:"نشط",
  submitted: "مقدم",
  under_review: "قيد المراجعة",
  shortlisted: "القائمة المختصرة",
  reserve: "الاحتياط",
  awaiting_confirmation: "بانتظار التأكيد",
  selected: "تم الاختيار",
  not_selected: "لم يتم الاختيار",
  withdrawn: "تم السحب",
  cancelled: "ملغى",
  accepted: "مقبول",
  declined: "مرفوض",
  pending: "قيد الانتظار",
  expired: "منتهي",
  phone_call: "مكالمة هاتفية",
  video_call: "مكالمة مرئية",
  per_week: "بالأسبوع",
  per_month: "بالشهر",
  per_hour: "بالساعة",
  per_shift: "لكل وردية",
  per_assignment: "لكل مهمة",
  per_day: "باليوم",
  morning: "صباح",
  afternoon: "بعد الظهر",
  evening: "مساء",
  night: "ليل",
  scheduled: "مجدول",
};
export function useHiringText() {
  const t = useDiscoveryText();
  return {
    ...t,
    status: (code: string) =>
      t.say(
        code.replaceAll("_", " ").replace(/^./, (v) => v.toUpperCase()),
        arabic[code] ?? "—",
      ),
  };
}
export function useHiringRead<T>(
  key: unknown[],
  load: () => Promise<T>,
  enabled = true,
) {
  return useQuery({
    queryKey: ["hiring", session.generation(), ...key],
    queryFn: load,
    enabled,
    retry: false,
  });
}
export function useHiringAction() {
  const qc = useQueryClient(),
    { say } = useHiringText();
  const lock = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      const err = apiError(e);
      setError(
        [err.safeMessage, ...Object.values(err.fields)]
          .filter(Boolean)
          .join(" · ") ||
          say(
            "The action could not be confirmed. Check the current record before trying again.",
            "تعذر تأكيد الإجراء. تحقق من السجل الحالي قبل إعادة المحاولة.",
          ),
      );
    } finally {
      await qc.invalidateQueries({ queryKey: ["hiring"] });
      await qc.invalidateQueries({ queryKey: ["job-eligibility"] });
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error };
}

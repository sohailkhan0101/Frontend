import {
  Award,
  BriefcaseBusiness,
  CreditCard,
  GraduationCap,
  HeartPulse,
  IdCard,
  Languages,
  UserRound,
} from "lucide-react";
import type { MessageKey } from "../../i18n/messages";
import { usePreferences } from "../../stores/preferences";

const icons = {
  about: UserRound,
  identityShort: IdCard,
  healthShort: HeartPulse,
  work: BriefcaseBusiness,
  qualifications: GraduationCap,
  credentials: Award,
  languages: Languages,
  payment: CreditCard,
};

export function ReviewSectionHeading({ label }: { label: MessageKey }) {
  const { t } = usePreferences();
  const Icon = icons[label as keyof typeof icons];
  return (
    <h2>
      {Icon && <Icon size={18} aria-hidden="true" />}
      {t(label)}
    </h2>
  );
}

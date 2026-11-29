import { Link } from "react-router-dom";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  BriefcaseBusiness,
  LockKeyhole,
} from "lucide-react";
import { Badge, Button } from "../../components/ui/primitives";
import { usePreferences } from "../../stores/preferences";
import type { MessageKey } from "../../i18n/messages";
import { PhotoDialog, Portrait, type ProfilePhoto } from "./ProfilePhoto";

export type ProfileSection = "professional" | "personal";
export function inProfileSection(label: MessageKey, section?: ProfileSection) {
  if (!section) return true;
  const professional = [
    "work",
    "qualifications",
    "credentials",
    "languages",
  ].includes(label);
  return professional === (section === "professional");
}

const statusCopy = {
  draft: "draftBody",
  submitted: "pendingBody",
  underReview: "pendingBody",
  approved: "approvedBody",
  changesRequested: "changesBody",
  suspended: "suspendedBody",
} as const;
function profileStatus(value: string) {
  switch (value) {
    case "in_progress":
      return "draft";
    case "pending_review":
    case "under_review":
      return "underReview";
    case "changes_requested":
      return "changesRequested";
    default:
      return Object.hasOwn(statusCopy, value)
        ? (value as keyof typeof statusCopy)
        : undefined;
  }
}

export function CandidateProfile({
  name,
  role,
  status,
  photo,
  resume,
  children,
}: {
  name?: string | null;
  role?: string;
  status: string;
  photo: ProfilePhoto;
  resume?: () => void;
  children: (section: ProfileSection) => ReactNode;
}) {
  const { t, locale } = usePreferences();
  const [section, setSection] = useState<ProfileSection>("professional");
  const [editing, setEditing] = useState(false);
  const key = profileStatus(status);
  return (
    <div className="candidate-profile">
      <header className="candidate-heading">
        <div className="candidate-cover" aria-hidden="true" />
        <div className="candidate-summary">
          <button
            type="button"
            className="portrait-edit"
            aria-label={t("profilePhoto")}
            onClick={() => setEditing(true)}
          >
            <Portrait value={photo.value} />
            <span className="portrait-camera">
              <Camera size={15} />
            </span>
          </button>
          <div className="candidate-name">
            <h1 tabIndex={-1}>
              <bdi>{name || t("myProfile")}</bdi>
            </h1>
            {role && (
              <p>
                <bdi>{role}</bdi>
              </p>
            )}
          </div>
          <Link to="/profile/reviews">{locale==="ar"?"مراجعاتي":"My reviews"}</Link>
          <div className="candidate-status">
            <span>{t("profileStatusLabel")}</span>
            <Badge tone={key === "approved" ? "success" : "brand"}>
              {key ? t(key) : status}
            </Badge>
          </div>
        </div>
        {key && (
          <div className="candidate-status-note">
            {t(statusCopy[key])}
            {resume && (
              <Button variant="ghost" onClick={resume}>
                {t("continue")}
              </Button>
            )}
          </div>
        )}
      </header>
      <div
        className="candidate-sections"
        role="group"
        aria-label={t("myProfile")}
      >
        {(["professional", "personal"] as const).map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={section === item}
            onClick={() => setSection(item)}
          >
            {item === "professional" ? (
              <BriefcaseBusiness size={17} />
            ) : (
              <LockKeyhole size={16} />
            )}
            {t(item === "professional" ? "careerProfile" : "privateDetails")}
          </button>
        ))}
      </div>
      {children(section)}
      {editing && (
        <PhotoDialog photo={photo} finish={() => setEditing(false)} />
      )}
    </div>
  );
}

export function SubmissionConfirmation({
  photo,
  go,
  preview = false,
}: {
  photo: ProfilePhoto;
  go: () => void;
  preview?: boolean;
}) {
  const { t } = usePreferences();
  const [prompt, setPrompt] = useState(false);
  return (
    <section className="submission-receipt">
      <span className="receipt-check">
        <Check size={30} />
      </span>
      <Badge tone="success">{t("submitted")}</Badge>
      <h1 tabIndex={-1}>{t("confirmation")}</h1>
      <p>{t("confirmationBody")}</p>
      <Button onClick={() => (photo.value ? go() : setPrompt(true))}>
        {t("myProfile")}
        <ArrowRight className="directional" size={16} />
      </Button>
      {preview && <small>{t("confirmationNote")}</small>}
      {prompt && <PhotoDialog optional photo={photo} finish={go} />}
    </section>
  );
}

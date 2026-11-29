import { previewPhoto } from "./ProfilePhoto";
import { usePreferences } from "../../stores/preferences";
import { usePreview } from "../../development/PreviewContext";
import { usePreviewNavigation } from "../../development/usePreviewNavigation";
import { CandidateProfile, SubmissionConfirmation } from "./CandidateProfile";
import { ProfileDetails, previewRoleName } from "./ProfileDetails";

export function MyProfile({
  confirmation = false,
}: {
  confirmation?: boolean;
}) {
  const { t, locale } = usePreferences();
  const { values, set } = usePreview();
  const nav = usePreviewNavigation();
  const photo = {
    value: values.profilePhoto ?? previewPhoto.value,
    save: (value: string) => {
      previewPhoto.value = value;
      set("profilePhoto", value);
    },
  };
  if (confirmation)
    return (
      <SubmissionConfirmation
        preview
        photo={photo}
        go={() => {
          set("status", "submitted");
          nav.go("profile");
        }}
      />
    );
  return (
    <CandidateProfile
      name={
        (locale === "ar" ? values.fullNameAr : values.fullNameEn) ||
        values.fullNameEn ||
        values.fullNameAr
      }
      role={previewRoleName(values.role, locale, t)}
      status={values.status || "draft"}
      photo={photo}
      resume={
        (values.status || "draft") === "draft"
          ? () => nav.go("personal")
          : undefined
      }
    >
      {(section) => <ProfileDetails sectionFilter={section} />}
    </CandidateProfile>
  );
}

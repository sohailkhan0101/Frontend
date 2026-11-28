import { usePreferences } from "../../../stores/preferences";
import { latestAdultBirthDate } from "../../../utils/birth-date";
import { usePreview } from "../../../development/PreviewContext";
import { previewLocations } from "../../../development/fixtures/locations";
import { PreviewUpload } from "../../../development/PreviewFields";
import { StepActions } from "../../../development/StepActions";
import { AboutYouFields } from "./AboutYouFields";
import { allowsNumericInput } from "../../../utils/numeric-input";
export function PersonalDetails() {
  const p = usePreview();
  const { t } = usePreferences();
  const underage = Boolean(p.values.birth && p.values.birth > latestAdultBirthDate());
  return (
    <>
      <AboutYouFields
        values={p.values}
        errors={underage ? { birth: t("minimumAge") } : undefined}
        locationSource={previewLocations}
        set={(name, value) => {
          if (
            ["height", "weight"].includes(name) &&
            !allowsNumericInput(value, false)
          )
            return;
          p.set(name, value);
          if ((name === "disability" || name === "chronic") && value === "no")
            p.setFile(`${name}Report`, undefined);
        }}
        renderReport={(kind) => (
          <PreviewUpload
            name={`${kind}Report`}
            required
            label={kind === "disability" ? "disabilityReport" : "chronicReport"}
          />
        )}
      />
      <StepActions to="work" disabled={underage} />
    </>
  );
}

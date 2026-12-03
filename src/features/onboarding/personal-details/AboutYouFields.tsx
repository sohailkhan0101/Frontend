import { ShieldCheck, HeartHandshake, UserRound } from "lucide-react";
import { type ComponentProps, type ReactNode } from "react";
import { PageHeading } from "../../../components/common/PageHeading";
import {
  Alert,
  Card,
  RadioCards,
  Input,
  Select,
} from "../../../components/ui/primitives";
import { usePreferences } from "../../../stores/preferences";
import { LocationFields } from "./LocationFields";
import { DateField } from "../../../components/forms/DateField";
import { latestAdultBirthDate } from "../../../utils/birth-date";
export function AboutYouFields({
  values,
  set,
  errors = {},
  renderReport,
  savedIdentityNumber,
  locationSource,
  identityOptions,
  expiryRequired,
}: {
  identityOptions?: { value: string; label: string }[];
  expiryRequired?: boolean;
  values: Record<string, string>;
  set: (name: string, value: string) => void;
  errors?: Record<string, string | undefined>;
  renderReport: (kind: "disability" | "chronic") => ReactNode;
  savedIdentityNumber?: string;
  locationSource?: ComponentProps<typeof LocationFields>["source"];
}) {
  const { t } = usePreferences();
  return (
    <>
      <PageHeading title={t("aboutTitle")} body={t("aboutCombinedBody")} />
      <section id="identity">
        <div className="section-intro">
          <h2 tabIndex={-1}>{t("identityShort")}</h2>
          <p>{t("identityBody")}</p>
        </div>
        <Card>
          <RadioCards
            label={t("identity")}
            required
            value={values.identityType}
            options={
              identityOptions ??
              (["nationalId", "iqama", "passport"] as const).map((key) => ({
                value: key,
                label: t(key),
              }))
            }
            onChange={(value) => {
              set("identityType", value);
              set("idNumber", "");
              set("identityExpiry", "");
            }}
          />
          <Input
            name="idNumber"
            value={values.idNumber || ""}
            onChange={(e) => set("idNumber", e.target.value)}
            error={errors.idNumber}
            required={!savedIdentityNumber}
            label={t("idNumber")}
            placeholder={!values.idNumber ? savedIdentityNumber : undefined}
            hint={
              !values.idNumber && savedIdentityNumber
                ? t("identitySaved")
                : undefined
            }
            dir="ltr"
            autoComplete="off"
          />
          {errors.identityType && <p role="alert">{errors.identityType}</p>}
          {expiryRequired && (
            <DateField
              name="identityExpiry"
              min={new Date().toLocaleDateString("sv-SE")}
              label={t("expiryDate")}
              required
              value={values.identityExpiry || ""}
              onChange={(v) => set("identityExpiry", v)}
              error={errors.identityExpiry}
            />
          )}
          {/* Scan ID hidden for now — feature not connected
          <Button
            variant="ghost"
            className="compact-scan"
            onClick={() => setScan(true)}
          >
            <ScanLine size={18} />
            {t("scan")} · {t("optional")}
          </Button>
          */}
          <div className="privacy-note">
            <ShieldCheck size={20} />
            <p>{t("idPrivacy")}</p>
          </div>
        </Card>
        {/* Scan dialog hidden for now
        <Dialog open={scan} onClose={() => setScan(false)} title={t("scan")}>
          <p>{t("scanNotice")}</p>
          <Button onClick={() => setScan(false)}>{t("manual")}</Button>
        </Dialog>
        */}
      </section>
      <section id="personal" className="combined-section">
        <Card>
          <div className="section-title">
            <UserRound size={20} />
            <h2 tabIndex={-1}>{t("basics")}</h2>
          </div>
          <div className="form-grid">
            <Input
              name="fullNameEn"
              required
              value={values.fullNameEn || ""}
              onChange={(e) => set("fullNameEn", e.target.value)}
              error={errors.fullNameEn}
              label={t("fullNameEn")}
              hint={t("nameHint")}
              dir="ltr"
              autoComplete="name"
            />
            <Input
              name="fullNameAr"
              required
              value={values.fullNameAr || ""}
              onChange={(e) => set("fullNameAr", e.target.value)}
              error={errors.fullNameAr}
              label={t("fullNameAr")}
              hint={t("nameHint")}
              dir="rtl"
            />
            <Select
              label={t("gender")}
              required
              value={values.gender || ""}
              onValueChange={(value) => set("gender", value)}
              error={errors.gender}
            >
              <option value="">{t("select")}</option>
              <option value="male">{t("male")}</option>
              <option value="female">{t("female")}</option>
            </Select>
            <DateField
              label={t("birth")}
              name="birth"
              required
              max={latestAdultBirthDate()}
              value={values.birth || ""}
              onChange={(value) => set("birth", value)}
              error={errors.birth}
            />
            <Input
              name="height"
              value={values.height || ""}
              onChange={(e) => set("height", e.target.value)}
              error={errors.height}
              required
              label={t("height")}
              type="number"
              inputMode="decimal"
              unit={t("cm")}
              min={50}
              max={250}
              step="0.01"
            />
            <Input
              name="weight"
              value={values.weight || ""}
              onChange={(e) => set("weight", e.target.value)}
              error={errors.weight}
              required
              label={t("weight")}
              type="number"
              inputMode="decimal"
              unit={t("kg")}
              min={20}
              max={300}
              step="0.01"
            />
          </div>
        </Card>
        <Card>
          <div className="section-title">
            <h2>{t("live")}</h2>
          </div>
          <LocationFields
            source={locationSource}
            values={values}
            errors={errors}
            onChange={(name, value, option) => {
              set(name, value);
              set(`${name}LabelEn`, option?.name_en || "");
              set(`${name}LabelAr`, option?.name_ar || option?.name_en || "");
            }}
          />
        </Card>
      </section>
      <section id="health" className="combined-section">
        <div className="section-intro">
          <h2 tabIndex={-1}>{t("healthShort")}</h2>
          <p>{t("healthCombinedBody")}</p>
        </div>
        <Alert>
          <div className="inline-icon">
            <HeartHandshake size={22} />
            <span>{t("healthPrivacy")}</span>
          </div>
        </Alert>
        <Card>
          {(["disability", "chronic"] as const).map((key) => (
            <div className="health-question" key={key}>
              <RadioCards
                label={t(key)}
                required
                value={values[key] || ""}
                options={(["no", "yes"] as const).map((value) => ({
                  value,
                  label: t(value),
                }))}
                onChange={(value) => {
                  set(key, value);
                }}
              />
              {errors[key] && (
                <p className="field-error" role="alert">
                  {errors[key]}
                </p>
              )}
              {values[key] === "yes" && renderReport(key)}
            </div>
          ))}
        </Card>
      </section>
    </>
  );
}

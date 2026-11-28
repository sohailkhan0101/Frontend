import { Check } from "lucide-react";
import { usePreferences } from "../../stores/preferences";

export interface StepperStep {
  id: string;
  label: string;
  passed?: boolean;
}

export function RegistrationStepper({
  steps,
  currentStepIndex,
  onStepClick,
  allowStepJump = false,
}: {
  steps: StepperStep[];
  currentStepIndex: number;
  onStepClick?: (index: number) => void;
  allowStepJump?: boolean;
}) {
  const { t } = usePreferences();

  return (
    <div className="reg-stepper-container">
      <nav className="registration-steps" aria-label={t("journey")}>
        <p className="registration-steps-label">{t("journey")}</p>
        <ol>
          {steps.map((step, index) => {
            const current = index === currentStepIndex;
            const passed = Boolean(step.passed || index < currentStepIndex);
            return (
              <li key={step.id}>
                <button
                  type="button"
                  disabled={!onStepClick || !(allowStepJump || passed || current)}
                  onClick={() => onStepClick?.(index)}
                  aria-current={current ? "step" : undefined}
                  className={passed && !current ? "step-passed" : undefined}
                >
                  <span aria-hidden="true">
                    {passed && !current ? <Check size={16} /> : index + 1}
                  </span>
                  {step.label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Phone: Collapses to "Step X of Y" + slim gradient progress bar */}
      <div className="reg-stepper-mobile" aria-label={t("journey")}>
        <div className="reg-stepper-mobile-info">
          <span className="reg-stepper-mobile-step">
            {t("step")} {currentStepIndex + 1} {t("of")} {steps.length}
          </span>
          {allowStepJump && onStepClick ? (
            <select
              className="reg-stepper-mobile-name reg-stepper-mobile-select"
              aria-label={t("journey")}
              value={currentStepIndex}
              onChange={(event) => onStepClick(Number(event.currentTarget.value))}
            >
              {steps.map((step, index) => (
                <option key={step.id} value={index}>{step.label}</option>
              ))}
            </select>
          ) : (
            <span className="reg-stepper-mobile-name">
              {steps[currentStepIndex]?.label}
            </span>
          )}
        </div>
        <div className="reg-stepper-mobile-track" role="progressbar" aria-valuenow={currentStepIndex + 1} aria-valuemin={1} aria-valuemax={steps.length}>
          <div
            className="reg-stepper-mobile-fill"
            style={{
              width: `${Math.round(((currentStepIndex + 1) / steps.length) * 100)}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}

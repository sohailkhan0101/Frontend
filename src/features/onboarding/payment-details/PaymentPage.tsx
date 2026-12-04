import { completedPages } from "../onboarding-progress";
import { DateField } from "../../../components/forms/DateField";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import {
  paymentApi,
  registrationBank,
  type PaymentPreference,
  type PaymentMethod,
  type Bank,
  type BankInput,
} from "../../../api/payment.api";
import { documentsApi } from "../../../api/documents.api";
import { authApi } from "../../../api/auth.api";
import { ApiError } from "../../../api/client";
import type { DocumentType, WorkerDocument } from "../../../types/worker";
import { usePreferences } from "../../../stores/preferences";
import { useApiTask } from "../../../hooks/useApiTask";
import { SaveFeedback } from "../../../components/forms/SaveFeedback";
import { FileUpload } from "../../../components/forms/FileUpload";
import { documentFileHint } from "../../../utils/document-display";
import { IbanInput } from "../../../components/forms/IbanInput";
import { Input, Button, Card, Select } from "../../../components/ui/primitives";
import { PageHeading } from "../../../components/common/PageHeading";
import { OnboardingPage } from "../OnboardingPage";
import { validReportFile } from "../personal-details/HealthReportUpload";
import { normalizeIban } from "../../../utils/iban";
import { useStepDraft } from "../stepDraft";
import { paymentFieldErrors, type PaymentErrors } from "./payment-validation";
import { BankNameSelect, useSaudiBankChoices } from "./BankNameSelect";
export function PaymentPage() {
  return (
    <OnboardingPage stepIndex={2}>
      <PaymentChoice />
    </OnboardingPage>
  );
}
function PaymentChoice() {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const task = useApiTask();
  const draft = useStepDraft("payment");
  const [saved, setSaved] = useState<PaymentPreference>();
  const [choice, setChoice] = useState<PaymentMethod | "">("");
  const [editingBank, setEditingBank] = useState(false);
  const loadMethod = (resumeBank: boolean) =>
    void task.run(async () => {
      setSaved(undefined);
      const current = await paymentApi.method();
      setSaved(current);
      setChoice(current.payment_method ?? "");
      setEditingBank(resumeBank && current.payment_method === "bank_transfer");
    });
  const reload = () => loadMethod(true);
  useEffect(reload, []);
  async function proceed() {
    if (!saved || !choice) return;
    await task.run(async () => {
      if (choice !== saved.payment_method)
        setSaved(await paymentApi.saveMethod(saved, choice));
      if (choice === "bank_transfer") {
        setEditingBank(true);
      } else {
        const progress = await authApi.progress("access");
        if (!completedPages(progress)[2])
          throw new ApiError("payment_incomplete");
        await draft.clear();
        navigate("/onboarding/review");
      }
    }, true);
  }
  if (editingBank)
    return (
      <PaymentEditor
        onBack={() => {
          setEditingBank(false);
          loadMethod(false);
        }}
      />
    );
  return (
    <>
      <PageHeading required title={t("paymentTitle")} body={t("paymentBody")} />
      <SaveFeedback task={task} reload={reload} />
      <Card>
        <Select
          required
          label={t("paymentPreference")}
          value={choice}
          disabled={!saved || task.blocked}
          onValueChange={(value) => setChoice(value as PaymentMethod)}
        >
          <option value="">{t("select")}</option>
          <option value="cash">{t("cash")}</option>
          <option value="bank_transfer">{t("bankTransfer")}</option>
        </Select>
      </Card>
      <div className="step-actions">
        <Button variant="ghost" onClick={() => navigate("/onboarding/questionnaire?back=1")}>
          {t("back")}
        </Button>
        <Button disabled={!saved || !choice || task.blocked} onClick={proceed}>
          {t("continue")}
        </Button>
      </div>
    </>
  );
}

function PaymentEditor({ onBack }: { onBack: () => void }) {
  const cache = useStepDraft<{
    name: string;
    holder: string;
    iban: string;
    expires: string;
    file?: File;
    certificateId?: string | null;
  }>("payment");
  const dirty = useRef(false);
  const { t } = usePreferences();
  const navigate = useNavigate();
  const task = useApiTask();
  const [validated, setValidated] = useState(false);
  const [serverErrors, setServerErrors] = useState<PaymentErrors>({});
  const clearServerError = (key: keyof PaymentErrors) =>
    setServerErrors((old) => ({ ...old, [key]: undefined }));
  useEffect(() => {
    if (!task.error || task.error.code === "payment_invalid") return;
    const mapped: PaymentErrors = {};
    for (const key of [
      "bank_name",
      "iban",
      "account_holder_name",
      "iban_certificate_document_id",
      "expires_on",
    ] as const)
      if (task.error.fields[key]) mapped[key] = "checkField";
    if (
      task.error.fields.file ||
      ["invalid_document", "document_too_large"].includes(task.error.code)
    )
      mapped.iban_certificate_document_id = "reportFileInvalid";
    if (task.error.code === "bank_details_conflict") mapped.iban = "checkField";
    setServerErrors(mapped);
  }, [task.error]);
  const [loaded, setLoaded] = useState(false),
    [bank, setBank] = useState<Bank | null>(null),
    [type, setType] = useState<DocumentType>(),
    [certificate, setCertificate] = useState<WorkerDocument>(),
    [file, setFile] = useState<File>(),
    [expires, setExpires] = useState("");
  const [name, setName] = useState(""),
    [holder, setHolder] = useState(""),
    [iban, setIban] = useState("");
  useEffect(() => {
    if (loaded && dirty.current)
      cache.write({
        name,
        holder,
        iban,
        expires,
        file,
        certificateId: certificate?.id ?? null,
      });
  }, [cache, loaded, name, holder, iban, expires, file, certificate]);
  const choices = useSaudiBankChoices();
  const bankName = name;
  const values = {
    name:
      bankName === bank?.bank_name ||
      (!choices.isError &&
        choices.data?.some(
          (row) => row.name_en === bankName || row.name_ar === bankName,
        ))
        ? bankName
        : "",
    holder,
    iban,
    bank,
    type,
    certificate,
    file,
    expires,
  };
  const errors = {
    ...serverErrors,
    ...(validated ? paymentFieldErrors(values) : {}),
  };
  const uploaded = useRef<{ file: File; document: WorkerDocument } | undefined>(
    undefined,
  );
  const reload = () =>
    void task.run(async () => {
      const [accounts, types, docs, draft] = await Promise.all([
        paymentApi.get(),
        documentsApi.types(),
        documentsApi.list(),
        cache.read(),
      ]);
      const saved = registrationBank(accounts.bank_accounts);
      setBank(saved);
      setName(draft?.name ?? saved?.bank_name ?? "");
      setIban(draft?.iban ?? "");
      setHolder(draft?.holder ?? "");
      setFile(draft?.file);
      setExpires(draft?.expires ?? "");
      uploaded.current = undefined;
      setType(
        types.document_types.find((item) => item.code === "iban_certificate"),
      );
      setCertificate(
        docs.documents.find(
          (item) =>
            item.id ===
            (draft?.certificateId === undefined
              ? saved?.iban_certificate_document_id
              : draft.certificateId),
        ),
      );
      setValidated(false);
      setServerErrors({});
      setLoaded(true);
    });
  useEffect(reload, []);
  async function save() {
    await task.run(async () => {
      setValidated(true);
      setServerErrors({});
      const issues = paymentFieldErrors(values);
      if (Object.keys(issues).length)
        throw new ApiError("payment_invalid", 422, 0, issues);
      if (!type) return;
      let doc = certificate;
      if (file) {
        if (uploaded.current?.file === file) doc = uploaded.current.document;
        else {
          doc = await documentsApi.upload(type.id, file, expires || undefined);
          uploaded.current = { file, document: doc };
        }
        setCertificate(doc);
        setFile(undefined);
        cache.write({ name, holder, iban, expires, certificateId: doc.id });
      }
      const data: Partial<BankInput> = {};
      if (!bank || bankName !== bank.bank_name) data.bank_name = bankName;
      if (iban) data.iban = normalizeIban(iban);
      if (holder) data.account_holder_name = holder.trim();
      if (doc && doc.id !== bank?.iban_certificate_document_id)
        data.iban_certificate_document_id = doc.id;
      const result = bank
        ? Object.keys(data).length
          ? await paymentApi.update(bank, data)
          : bank
        : await paymentApi.create(data as BankInput);
      dirty.current = false;
      await cache.clear();
      setBank(result);
      setFile(undefined);
      setIban("");
      setHolder("");
      const progress = await authApi.progress("access");
      if (!completedPages(progress)[2])
        throw new ApiError("payment_incomplete");
      navigate("/onboarding/review");
    }, true);
  }
  return (
    <>
      <PageHeading required title={t("paymentTitle")} body={t("paymentBody")} />
      <SaveFeedback
        task={task}
        reload={() => {
          dirty.current = false;
          void cache.clear().then(reload);
        }}
      />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset
          className="screen-fieldset"
          disabled={!loaded || task.blocked}
        >
          <Card>
            <div className="form-stack">
              <BankNameSelect
                choices={choices}
                savedName={bank?.bank_name}
                error={errors.bank_name ? t(errors.bank_name) : undefined}
                value={name}
                onChange={(value) => {
                  dirty.current = true;
                  setName(value);
                  clearServerError("bank_name");
                }}
              />
              <IbanInput
                required={!bank}
                value={iban}
                onChange={(value) => {
                  dirty.current = true;
                  setIban(value);
                  clearServerError("iban");
                }}
                errorMessage={errors.iban ? t(errors.iban) : undefined}
                savedSummary={bank?.iban_masked}
                showError={validated}
              />
              <Input
                required={!bank}
                label={t("holder")}
                error={
                  errors.account_holder_name
                    ? t(errors.account_holder_name)
                    : undefined
                }
                value={holder}
                placeholder={bank?.account_holder_name_masked}
                hint={bank ? t("retainSavedValue") : undefined}
                maxLength={200}
                onChange={(e) => {
                  dirty.current = true;
                  setHolder(e.target.value);
                  clearServerError("account_holder_name");
                }}
                autoComplete="off"
              />
              <FileUpload
                required
                label={t("ibanCertificate")}
                errorMessage={
                  errors.iban_certificate_document_id
                    ? t(errors.iban_certificate_document_id)
                    : undefined
                }
                help={`${file ? t("fileSaveHint") : certificate ? t("savedFile") : ""} ${documentFileHint(type)}`.trim()}
                file={file}
                saved={certificate}
                accept={type?.allowed_mime_types.join(",")}
                validate={(value) =>
                  type && validReportFile(value, type)
                    ? undefined
                    : t("reportFileInvalid")
                }
                onChange={(value) => {
                  dirty.current = true;
                  setFile(value);
                  clearServerError("iban_certificate_document_id");
                  if (!value) setCertificate(undefined);
                }}
              />
              {file && type?.requires_expiry && (
                <DateField
                  required
                  label={t("expiryDate")}
                  error={errors.expires_on ? t(errors.expires_on) : undefined}
                  min={new Date().toISOString().slice(0, 10)}
                  value={expires}
                  onChange={(value) => {
                    dirty.current = true;
                    setExpires(value);
                    clearServerError("expires_on");
                  }}
                />
              )}
            </div>
            <div className="privacy-note">
              <ShieldCheck size={20} />
              <p>{t("paymentPrivacy")}</p>
            </div>
          </Card>
        </fieldset>
        <div className="step-actions">
          <Button type="button" variant="ghost" onClick={onBack}>
            {t("back")}
          </Button>
          <Button type="submit" disabled={!loaded || task.blocked}>
            {t("review")}
          </Button>
        </div>
      </form>
    </>
  );
}

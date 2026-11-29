import { word } from "./data";
type Data = Record<string, unknown>;
export const obj = (v: unknown): Data =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Data) : {};
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
export const local = (x: Data, key: string, ar: boolean) =>
  String(
    x[key + (ar ? "_ar" : "_en")] || x[key + "_en"] || x[key + "_ar"] || "",
  );
export interface Field {
  key: string;
  title: string;
  group: string;
  value: string;
  target?: string;
  file?: { id: string; response?: string };
  format: (v: unknown) => string;
  changePaths: string[];
}
export function snapshot(
  data: Data,
  ar: boolean,
  lookup: Record<string, string> = {},
) {
  const fields: Field[] = [];
  const unavailable = ar ? "غير متاح" : "Unavailable";
  const format = (v: unknown): string => {
    if (Array.isArray(v)) return v.map(format).join(", ") || "—";
    if (v === null || v === undefined || v === "") return "—";
    if (typeof v === "object")
      return (
        local(obj(v), "name", ar) ||
        local(obj(v), "label", ar) ||
        String(obj(v).original_filename || unavailable)
      );
    const value = String(v);
    return (
      lookup[value] ||
      (uuid.test(value)
        ? unavailable
        : /^(yes|no|true|false|morning|evening|male|female|national_id|passport|pending_review|approved)$/.test(
              value,
            )
          ? word(value, ar)
          : value)
    );
  };
  function walk(value: unknown, path: string[], section: string) {
    const key = path.at(-1)!;
    if (uuid.test(key) || key === "code" || key === "forms") return;
    if (key === "id" || key === "slug" || /(_slug|_code|_version)$/.test(key))
      return;
    const record = obj(value);
    if (
      Array.isArray(value) &&
      value.some((v) => typeof v === "object" && v !== null)
    ) {
      value.forEach((v, i) => walk(v, [...path, String(i)], section));
      return;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if (
        path.includes("documents") &&
        typeof record.id === "string" &&
        !record.document_id
      )
        walk(record.id, [...path, "document_id"], section);
      for (const [k, v] of Object.entries(record))
        walk(v, [...path, k], section);
      return;
    }
    const isRef = /_ids?$/.test(key);
    if (
      isRef &&
      !key.endsWith("_document_id") &&
      ![
        "document_id",
        "iban_certificate_document_id",
        "taxonomy_role_id",
        "nationality_id",
        "nationality_country_id",
        "residence_country_id",
        "country_id",
        "city_id",
        "region_id",
        "education_level_id",
        "language_reference_id",
        "document_type_id",
        "city_ids",
      ].includes(key)
    )
      return;
    const display = (v: unknown) =>
      isRef
        ? (Array.isArray(v) ? v : [v])
            .map(
              (x) =>
                lookup[key + ":" + String(x)] ||
                lookup[String(x)] ||
                unavailable,
            )
            .join(", ")
        : ["payment_method", "proficiency_level"].includes(key) &&
            typeof v === "string"
          ? word(v, ar)
          : format(v);
    const file =
      key.endsWith("document_id") && typeof value === "string"
        ? { id: value }
        : undefined;
    fields.push({
      key: path.join("."),
      title: word(key, ar),
      group: section,
      value: file
        ? ar
          ? "المستند المقدم"
          : "Submitted document"
        : display(value),
      file,
      target: file?.id,
      format: file
        ? (v) =>
            v == null
              ? "—"
              : local(obj(v), "name", ar) ||
                String(
                  obj(v).original_filename ||
                    (ar ? "نسخة المستند" : "Document copy"),
                )
        : display,
      changePaths: [path.join(".")],
    });
  }
  for (const [k, v] of Object.entries(data))
    walk(v, [k], k === "role" ? word("taxonomy_role_id", ar) : word(k, ar));
  list(data.forms).forEach((input, fi) => {
    const form = obj(input),
      bp = obj(form.blueprint),
      answers = obj(form.answers),
      files = obj(form.files);
    const group = local(bp, "title", ar) || word("forms", ar);
    const questions = list(bp.questions).map(obj);
    const keys = new Set(Object.keys(answers));
    for (const q of questions) keys.add(String(q.question_key));
    Array.from(keys).forEach((key, index) => {
      const q = questions.find((q) => q.question_key === key) ?? {};
      const title =
        local(q, "text", ar) || (ar ? "سؤال " : "Question ") + (index + 1);
      const options = list(q.options).map(obj);
      const render = (v: unknown): string =>
        Array.isArray(v)
          ? v.map(render).join(", ") || "—"
          : local(
              options.find((o) =>
                [o.key, o.option_key, o.value_code].includes(v),
              ) ?? {},
              "label",
              ar,
            ) || format(v);
      const base = "forms." + String(form.form_id || form.id || fi);
      fields.push({
        key: base + ".answers." + key,
        title,
        group,
        value: render(answers[key]),
        format: render,
        changePaths: [
          "forms." + key,
          base + ".answers." + key,
          "forms." + fi + ".answers." + key,
        ],
      });
      const byAnswer = list(answers[key])
        .filter((id) => typeof id === "string" && files[id])
        .map((id) => ({ id, ...obj(files[id]) }));
      const uploaded = files[key] ?? byAnswer;
      const attachments = Array.isArray(uploaded)
        ? uploaded
        : Object.entries(obj(uploaded)).map(([id, meta]) => ({
            id,
            ...obj(meta),
          }));
      attachments.forEach((f) => {
        const item = obj(f),
          id = String(item.id || item.file_id || "");
        if (id && typeof form.response_id === "string")
          fields.push({
            key: base + ".files." + key + "." + id,
            title,
            group,
            target:
              typeof item.document_id === "string"
                ? item.document_id
                : undefined,
            value: String(item.original_filename || item.filename || title),
            file: { id, response: form.response_id },
            format: render,
            changePaths: [
              base + ".files." + key,
              "forms." + fi + ".files." + key,
              "forms." + key,
              base + ".answers." + key,
              "forms." + fi + ".answers." + key,
            ],
          });
      });
    });
  });
  return fields;
}

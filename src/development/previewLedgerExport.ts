import { strToU8, zipSync } from "fflate";
import type { Payment } from "../features/staffRecords/data";
const xml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function exportLedger(
  payments: Payment[],
  totals: {
    currency_code: string;
    total_amount: string;
    payment_count: number;
  }[],
  format: string,
) {
  const columns = [
    "full_name_en",
    "full_name_ar",
    "title_en",
    "title_ar",
    "payment_date",
    "amount",
    "currency_code",
    "payment_method",
    "status",
  ] as const;
  const sheets = [
    {
      name: "Payments",
      rows: [
        [...columns],
        ...payments.map((p) => columns.map((k) => p[k] || "")),
      ],
    },
    {
      name: "Totals",
      rows: [
        ["currency_code", "total_amount", "payment_count"],
        ...totals.map((t) => [
          t.currency_code,
          t.total_amount,
          String(t.payment_count),
        ]),
      ],
    },
  ];
  return exportSheets(sheets,format);
}
export function exportSheets(sheets:{name:string,rows:string[][]}[],format:string){
  if (format !== "xlsx") {
    const csv = sheets
      .map((s) =>
        [
          s.name,
          ...s.rows.map((row) =>
            row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","),
          ),
        ].join("\r\n"),
      )
      .join("\r\n\r\n");
    return new Blob(["\uFEFF", csv], { type: "text/csv" });
  }
  const ns = "http://schemas.openxmlformats.org",
    rel = ns + "/officeDocument/2006/relationships",
    spread = ns + "/spreadsheetml/2006/main",
    rels = (items: string) =>
      '<Relationships xmlns="' +
      ns +
      '/package/2006/relationships">' +
      items +
      "</Relationships>",
    link = (id: number, type: string, target: string) =>
      '<Relationship Id="rId' +
      id +
      '" Type="' +
      rel +
      "/" +
      type +
      '" Target="' +
      target +
      '"/>';
  const files: Record<string, Uint8Array> = {};
  files["_rels/.rels"] = strToU8(
    rels(link(1, "officeDocument", "xl/workbook.xml")),
  );
  files["xl/workbook.xml"] = strToU8(
    '<workbook xmlns="' +
      spread +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      sheets
        .map(
          (s, i) =>
            '<sheet name="' +
            s.name +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join("") +
      "</sheets></workbook>",
  );
  files["xl/_rels/workbook.xml.rels"] = strToU8(
    rels(
      sheets
        .map((_, i) =>
          link(i + 1, "worksheet", "worksheets/sheet" + (i + 1) + ".xml"),
        )
        .join(""),
    ),
  );
  const prefix = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  files["[Content_Types].xml"] = strToU8(
    '<Types xmlns="' +
      ns +
      '/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      prefix +
      'sheet.main+xml"/>' +
      sheets
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="' +
            prefix +
            'worksheet+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  sheets.forEach((s, i) => {
    files["xl/worksheets/sheet" + (i + 1) + ".xml"] = strToU8(
      '<worksheet xmlns="' +
        spread +
        '"><sheetData>' +
        s.rows
          .map(
            (row) =>
              "<row>" +
              row
                .map(
                  (v) => '<c t="inlineStr"><is><t>' + xml(v) + "</t></is></c>",
                )
                .join("") +
              "</row>",
          )
          .join("") +
        "</sheetData></worksheet>",
    );
  });
  return new Blob([new Uint8Array(zipSync(files))], { type: prefix + "sheet" });
}

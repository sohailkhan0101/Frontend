import { Fragment, useRef, useState, type ReactNode } from "react";
import { useHiringText } from "../applications/shared";
import { Button } from "../../components/ui/primitives";
import type { z } from "zod";
import type { PolicyContent } from "./contracts";

type RichNode = {
  type?: string;
  text?: string;
  content?: RichNode[];
  marks?: { type: string }[];
  attrs?: { level?: number };
};
export function richText(value: unknown): ReactNode {
  if (!value || typeof value !== "object") return null;
  const node = value as RichNode,
    children = node.content?.map((v, i) => (
      <Fragment key={i}>{richText(v)}</Fragment>
    ));
  if (typeof node.text === "string")
    return (node.marks || []).reduce<ReactNode>(
      (t, m) =>
        m.type === "bold" ? (
          <strong>{t}</strong>
        ) : m.type === "italic" ? (
          <em>{t}</em>
        ) : m.type === "underline" ? (
          <u>{t}</u>
        ) : m.type === "strike" ? (
          <s>{t}</s>
        ) : (
          t
        ),
      node.text,
    );
  switch (node.type) {
    case "paragraph":
      return <p>{children}</p>;
    case "heading":
      return node.attrs?.level === 2 ? (
        <h2>{children}</h2>
      ) : (
        <h3>{children}</h3>
      );
    case "bulletList":
      return <ul>{children}</ul>;
    case "orderedList":
      return <ol>{children}</ol>;
    case "listItem":
      return <li>{children}</li>;
    case "hardBreak":
      return <br />;
    default:
      return <>{children}</>;
  }
}
function parseDom(node: ChildNode, marks: string[] = []): RichNode[] {
  if (node.nodeType === Node.TEXT_NODE)
    return node.textContent
      ? [
          {
            type: "text",
            text: node.textContent,
            ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
          },
        ]
      : [];
  if (!(node instanceof HTMLElement)) return [];
  const mark: Record<string, string> = {
    STRONG: "bold",
    B: "bold",
    I: "italic",
    EM: "italic",
    U: "underline",
    S: "strike",
    STRIKE: "strike",
  };
  const content = [...node.childNodes].flatMap((child) =>
    parseDom(
      child,
      mark[node.tagName] ? [...marks, mark[node.tagName]] : marks,
    ),
  );
  switch (node.tagName) {
    case "P":
    case "DIV":
      return [{ type: "paragraph", content }];
    case "H2":
    case "H3":
      return [
        { type: "heading", attrs: { level: Number(node.tagName[1]) }, content },
      ];
    case "BR":
      return [{ type: "hardBreak" }];
    case "UL":
      return [{ type: "bulletList", content }];
    case "OL":
      return [{ type: "orderedList", content }];
    case "LI":
      return [{ type: "listItem", content: blocks(content) }];
    default:
      return content;
  }
}
function blocks(nodes: RichNode[]) {
  const result: RichNode[] = [];
  let inline: RichNode[] = [];
  function flush() {
    if (inline.length) {
      result.push({ type: "paragraph", content: inline });
      inline = [];
    }
  }
  for (const n of nodes) {
    if (n.type === "text" || n.type === "hardBreak") inline.push(n);
    else {
      flush();
      result.push(n);
    }
  }
  flush();
  return result;
}
export function BilingualDraft({
  record: r,
  lockTitles,
  busy,
  save,
}: {
  record: z.infer<typeof PolicyContent>;
  busy: boolean;
  lockTitles: boolean;
  save: (data: object) => void;
}) {
  const { say } = useHiringText(),
    [error, setError] = useState(""),
    dirty = useRef(new Set<string>()),
    editors = useRef<Record<string, HTMLDivElement | null>>({});
  return (
    <form
      className="forms-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          content: Record<string, unknown> = {};
        for (const lang of ["en", "ar"]) {
          if (!dirty.current.has(lang)) continue;
          const root = editors.current[lang]!;
          const tree = {
            type: "doc",
            content: blocks([...root.childNodes].flatMap((n) => parseDom(n))),
          };
          if (new Blob([JSON.stringify(tree)]).size > 1048576) {
            setError(
              say(
                "Each translation must fit within 1 MiB.",
                "يجب ألا تتجاوز الترجمة ميبيبايت واحد.",
              ),
            );
            return;
          }
          content[lang] = tree;
        }
        setError("");
        save({
          row_version: r.row_version,
          ...(!lockTitles && f.get("title_en") !== r.title_en ? { title_en: f.get("title_en") } : {}),
          ...(!lockTitles && f.get("title_ar") !== (r.title_ar || "") ? { title_ar: f.get("title_ar") } : {}),
          change_summary: f.get("summary") || null,
          ...(Object.keys(content).length ? { content } : {}),
        });
      }}
    >
      {["en", "ar"].map((lang) => (
        <fieldset key={lang} className="forms-stack">
          <legend>
            {lang === "en"
              ? say("English edition", "الإصدار الإنجليزي")
              : say("Arabic edition", "الإصدار العربي")}
          </legend>
          <label>
            {say("Title", "العنوان")}
            <input
              required
              readOnly={lockTitles}
              name={"title_" + lang}
              defaultValue={(lang === "en" ? r.title_en : r.title_ar) || ""}
              dir={lang === "ar" ? "rtl" : "ltr"}
            />
          </label>
          <div className="forms-inline">
            {[
              [say("Paragraph", "فقرة"), "formatBlock", "p"],
              [say("Heading", "عنوان"), "formatBlock", "h2"],
              [say("Bullets", "قائمة نقطية"), "insertUnorderedList", ""],
              [say("Numbered list", "قائمة رقمية"), "insertOrderedList", ""],
              [say("Bold", "عريض"), "bold", ""],
              [say("Italic", "مائل"), "italic", ""],
              [say("Underline", "تسطير"), "underline", ""],
            ].map(([label, cmd, val]) => (
              <button
                type="button"
                key={label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  editors.current[lang]?.focus();
                  document.execCommand(cmd, false, val);
                  dirty.current.add(lang);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className="policy-editor"
            role="textbox"
            aria-label={
              lang === "en"
                ? say("English text", "النص الإنجليزي")
                : say("Arabic text", "النص العربي")
            }
            aria-multiline="true"
            dir={lang === "ar" ? "rtl" : "ltr"}
            contentEditable
            suppressContentEditableWarning
            ref={(el) => {
              editors.current[lang] = el;
            }}
            onInput={() => dirty.current.add(lang)}
            onDrop={(e) => e.preventDefault()}
            onPaste={(e) => {
              e.preventDefault();
              document.execCommand(
                "insertText",
                false,
                e.clipboardData.getData("text/plain"),
              );
            }}
          >
            {richText(r.content[lang])}
          </div>
        </fieldset>
      ))}
      <label>
        {say("Change summary", "ملخص التغييرات")}
        <textarea name="summary" defaultValue={r.change_summary || ""} />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button disabled={busy} type="submit">
        {say("Save draft", "حفظ المسودة")}
      </Button>
    </form>
  );
}

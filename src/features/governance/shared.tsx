import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { request, type AuthPolicy } from "../../api/client";
import { Select } from "../../components/ui/Select";
import { Button } from "../../components/ui/primitives";
import {
  useHiringRead,
  useHiringAction,
  useHiringText,
} from "../applications/shared";
import { ReadState } from "../jobs/discoveryUi";
import { AdminPagination } from "../admin/AdminPagination";
export const pageOf = <T,>(schema: z.ZodType<T>) =>
  z.object({
    items: schema.array(),
    pagination: z.object({ total_pages: z.number(), total_items: z.number() }),
  });
export function useRead<T>(
  url: string,
  schema: z.ZodType<T>,
  params: object = {},
  enabled = true,
  policy: AuthPolicy = "access",
) {
  const { locale } = useHiringText();
  return useHiringRead(
    ["governance", url, params, locale, policy],
    () => request({ url, params }, schema, policy),
    enabled,
  );
}
export function write<T>(
  url: string,
  method: string,
  data: object | undefined,
  schema: z.ZodType<T>,
) {
  return request({ url, method, data }, schema, "access", false);
}
export function useWork() {
  const action = useHiringAction(),
    qc = useQueryClient();
  return {
    ...action,
    perform: (fn: () => Promise<unknown>) =>
      action.run(async () => {
        await fn();
        await qc.invalidateQueries({ queryKey: ["worker-policy-state"] });
      }),
  };
}
export function useView() {
  const [p, set] = useSearchParams();
  return {
    p,
    size: [2, 10, 25, 50].includes(Number(p.get("size")))
      ? Number(p.get("size"))
      : 10,
    page: Math.max(1, Math.floor(Number(p.get("page"))) || 1),
    change: (values: Record<string, string>) => {
      const next = new URLSearchParams(p);
      if (!("page" in values) && !("detail" in values)) next.delete("page");
      for (const [k, v] of Object.entries(values))
        v ? next.set(k, v) : next.delete(k);
      set(next);
    },
  };
}
export function Results<T>({
  q,
  children,
}: {
  q: {
    data?: T;
    error: Error | null;
    isError: boolean;
    refetch: () => unknown;
  };
  children: (v: T) => ReactNode;
}) {
  return q.data !== undefined && !q.isError ? (
    <>{children(q.data)}</>
  ) : (
    <ReadState error={q.error} retry={() => void q.refetch()} />
  );
}
export function Pager({ total, pages }: { total: number; pages: number }) {
  const { page, size, change } = useView();
  const { say } = useHiringText();
  return (
    <footer className="staff-pagination">
      <span>
        {Math.min(total, (page - 1) * size + 1)}–{Math.min(total, page * size)}{" "}
        / {total}
      </span>
      <Pick
        label={say("Rows per page", "عدد الصفوف")}
        value={String(size)}
        change={(v) => change({ size: v, page: "1" })}
        options={[2, 10, 25, 50].map((n) => ({
          value: String(n),
          label: String(n),
        }))}
      />
      <AdminPagination
        page={page}
        pages={Math.max(1, pages)}
        onChange={(p) => change({ page: String(p) })}
      />
    </footer>
  );
}
export type Opt = { value: string; label: string };
export function Pick({
  label,
  value,
  change,
  options,
  empty = "—",
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  options: Opt[];
  empty?: string;
}) {
  return (
    <Select label={label} value={value} onValueChange={change}>
      <option value="">{empty}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
export type Field = {
  key: string;
  label: string;
  kind?: "area" | "number" | "date" | "datetime-local" | "check";
  options?: Opt[];
  optional?: boolean;
  min?: number;
  maxLength?: number;
};
export function Editor({
  fields,
  initial = {},
  submit,
  label,
  disabled = false,
}: {
  fields: Field[];
  initial?: Record<string, string>;
  submit: (v: Record<string, string>) => void;
  label: string;
  disabled?: boolean;
}) {
  const [v, set] = useState(initial);
  const change = (k: string, x: string) => set({ ...v, [k]: x });
  return (
    <form
      className="forms-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) submit(v);
      }}
    >
      {fields.map((f) =>
        f.options ? (
          <Pick
            key={f.key}
            label={f.label}
            value={v[f.key] || ""}
            change={(x) => change(f.key, x)}
            options={f.options}
          />
        ) : (
          <label key={f.key}>
            {f.kind === "check" ? (
              <>
                <input
                  type="checkbox"
                  checked={v[f.key] === "true"}
                  onChange={(e) => change(f.key, String(e.target.checked))}
                />{" "}
                {f.label}
              </>
            ) : (
              <>
                {f.label}
                {f.kind === "area" ? (
                  <textarea
                    maxLength={f.maxLength}
                    required={!f.optional}
                    value={v[f.key] || ""}
                    onChange={(e) => change(f.key, e.target.value)}
                  />
                ) : (
                  <input
                    required={!f.optional}
                    type={f.kind || "text"}
                    min={f.min}
                    maxLength={f.maxLength}
                    value={v[f.key] || ""}
                    onChange={(e) => change(f.key, e.target.value)}
                  />
                )}
              </>
            )}
          </label>
        ),
      )}
      <Button
        type="submit"
        disabled={
          disabled ||
          fields.some(
            (f) => !f.optional && f.kind !== "check" && !v[f.key]?.trim(),
          )
        }
      >
        {label}
      </Button>
    </form>
  );
}
export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  const { say } = useHiringText();
  return (
    <table className="staff-table governance-table">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
        {!rows.length && (
          <tr>
            <td colSpan={head.length}>
              {say("No matching records", "لا توجد سجلات مطابقة")}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
export function generatedCode(prefix: string) {
  return prefix + "_" + crypto.randomUUID().replaceAll("-", "");
}

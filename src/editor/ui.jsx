// Small building blocks shared by the editor's screens.
import { useEffect, useId, useState } from "react";

export const ink = "text-[#3c2415]";

export function Button({ kind = "secondary", className = "", ...props }) {
  const look = {
    primary: "bg-[#3c2415] text-[#fff8e7] hover:bg-[#2a190e] border-[#3c2415]",
    secondary: "bg-white text-[#3c2415] hover:bg-[#fff1d6] border-[#d4a574]",
    danger: "bg-[#8a1c1c] text-white hover:bg-[#6f1515] border-[#8a1c1c]",
    quiet: "bg-transparent text-[#8b5a2b] hover:bg-[#fff1d6] border-transparent underline underline-offset-2",
  }[kind];
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-full border-2 px-5 py-2.5 text-[15px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#d4a574] ${look} ${className}`}
      {...props}
    />
  );
}

export function Card({ className = "", ...props }) {
  return (
    <div
      className={`rounded-2xl border border-[#d4a574]/50 bg-white p-5 md:p-6 shadow-[0_8px_24px_rgba(60,36,21,0.07)] ${className}`}
      {...props}
    />
  );
}

export function Section({ title, help, children }) {
  return (
    <Card className="grid gap-4">
      <div>
        <h3 className="text-[20px] font-black leading-tight">{title}</h3>
        {help && <p className="mt-1 text-[15px] text-[#3c2415]/70">{help}</p>}
      </div>
      {children}
    </Card>
  );
}

export function Field({ label, help, error, children, id }) {
  return (
    <div className="grid gap-1.5 min-w-0">
      <label htmlFor={id} className="text-[15px] font-bold">
        {label}
      </label>
      {help && <p className="-mt-1 text-[14px] leading-snug text-[#3c2415]/65">{help}</p>}
      {children}
      {error && <p className="text-[14px] font-bold text-[#8a1c1c]">{error}</p>}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border-2 border-[#d4a574]/60 bg-[#fffdf8] px-3.5 py-2.5 text-[16px] text-[#3c2415] focus:border-[#8b5a2b] focus:outline-none";

export function TextField({ label, help, value, onChange, multiline = false, rows = 4, placeholder }) {
  const id = useId();
  return (
    <Field label={label} help={help} id={id}>
      {multiline ? (
        <textarea
          id={id}
          rows={rows}
          className={`${inputClass} leading-relaxed`}
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className={inputClass}
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

/**
 * A number typed as text. The site only changes when the text is a valid
 * number (or empty), so half-typed values don't get saved.
 */
export function NumberField({ label, help, value, onChange, parse, problem, placeholder }) {
  const id = useId();
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    if (parse(text) !== value) setText(value == null ? "" : String(value));
    // Only follow outside changes (a map click, a reload), not our own typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const parsed = parse(text);
  const invalid = text.trim() !== "" && parsed === undefined;
  return (
    <Field label={label} help={help} id={id} error={invalid ? problem : null}>
      <input
        id={id}
        inputMode="decimal"
        className={`${inputClass} max-w-[16rem]`}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          const next = parse(e.target.value);
          if (next !== undefined) onChange(next);
        }}
      />
    </Field>
  );
}

/** "" -> null, a four-digit year -> number, anything else -> undefined (invalid). */
export function parseYear(text) {
  const t = text.trim();
  if (t === "") return null;
  return /^\d{4}$/.test(t) ? Number(t) : undefined;
}

export function parseNumber(text) {
  const t = text.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export function Pill({ tone, children }) {
  const look = {
    ready: "bg-[#e3f1e6] text-[#24563a] border-[#9cc9a9]",
    todo: "bg-[#fff1d6] text-[#7a4a12] border-[#e2b877]",
    info: "bg-[#f3ece2] text-[#5b4636] border-[#d9c7b2]",
  }[tone];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[13px] font-bold ${look}`}>
      {children}
    </span>
  );
}

export function Notice({ tone = "info", children }) {
  const look = {
    info: "border-[#d4a574]/60 bg-[#fff8e7]",
    warn: "border-[#e2b877] bg-[#fff1d6]",
    error: "border-[#c97b7b] bg-[#fbe9e9]",
    good: "border-[#9cc9a9] bg-[#e9f5ec]",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`rounded-2xl border-2 px-5 py-4 text-[16px] leading-relaxed ${look}`}>
      {children}
    </div>
  );
}

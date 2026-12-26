"use client";

import { Field, Input } from "./field";

/** A labelled number box. The text is kept as typed, so half-typed numbers are not lost. */
export function NumField({ id, label, value, onChange, hint, step = "any", min, max }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string; step?: string; min?: number; max?: number }) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input id={id} type="number" inputMode="decimal" step={step} min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Text to number. Empty or unreadable text gives NaN. */
export const toNum = (s: string) => (s.trim() === "" ? NaN : Number(s));
/** Text to number, or null when the box is empty. */
export const toNumOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

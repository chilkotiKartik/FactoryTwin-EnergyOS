/** Quote a CSV cell; neutralise spreadsheet formula injection in text cells. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : "";
  if (typeof v === "boolean") return v ? "true" : "false";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(meta: Record<string, string>, header: string[], rows: unknown[][]): string {
  const lines = Object.entries(meta).map(([k, v]) => `# ${k}: ${v.replace(/[\r\n]+/g, " ")}`);
  lines.push(header.map(csvCell).join(","));
  for (const r of rows) lines.push(r.map(csvCell).join(","));
  return lines.join("\n") + "\n";
}

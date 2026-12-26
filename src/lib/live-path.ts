/** The live pages, and nothing else: used to come back after signing in, so it must never accept another address. */
export function livePath(v: unknown): string | null {
  return typeof v === "string" && /^\/live(\/(furnace|moulding|supervisor|practice))?$/.test(v) ? v : null;
}

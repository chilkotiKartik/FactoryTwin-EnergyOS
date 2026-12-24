import { cn } from "@/lib/cn";

export function Table({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-[13px] [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-white/[0.03]", className)}>{children}</table>
    </div>
  );
}
export function Th({ className, children, align = "left", ...p }: React.ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <th
      scope="col"
      className={cn("sticky top-0 z-[1] whitespace-nowrap border-b border-line-strong bg-surface-solid/90 px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-3 backdrop-blur", align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left", className)}
      {...p}
    >
      {children}
    </th>
  );
}
export function Td({ className, children, align = "left", ...p }: React.TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <td className={cn("whitespace-nowrap border-b border-line px-3 py-2 text-ink transition-colors", align === "right" ? "num text-right" : align === "center" ? "text-center" : "", className)} {...p}>
      {children}
    </td>
  );
}

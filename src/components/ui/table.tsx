import { cn } from "@/lib/cn";

export function Table({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-[15px] [&_tbody_tr:hover]:bg-surface-3", className)}>{children}</table>
    </div>
  );
}
export function Th({ className, children, align = "left", ...p }: React.ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap border-b border-line px-3 py-2 text-[14px] font-normal text-ink-3 first:pl-5 last:pr-5", align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left", className)}
      {...p}
    >
      {children}
    </th>
  );
}
export function Td({ className, children, align = "left", ...p }: React.TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <td className={cn("whitespace-nowrap border-b border-line px-3 py-2.5 text-ink first:pl-5 last:pr-5", align === "right" ? "num text-right" : align === "center" ? "text-center" : "", className)} {...p}>
      {children}
    </td>
  );
}

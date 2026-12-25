import { cn } from "@/lib/cn";

export function EmptyState({ title, children, action, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-1.5 px-5 py-8", className)}>
      <h3 className="text-[17px] font-semibold text-ink">{title}</h3>
      {children ? <div className="max-w-md text-[16px] text-ink-3">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

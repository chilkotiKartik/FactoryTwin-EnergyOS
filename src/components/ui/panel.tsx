import { cn } from "@/lib/cn";

export function Panel({ className, children, id }: { className?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("glass min-w-0 rounded-xl border border-line", className)}>
      {children}
    </section>
  );
}

export function PanelHeader({ title, subtitle, actions, className }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3", className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-ink"><span aria-hidden className="h-3.5 w-1 rounded-full bg-gradient-to-b from-accent to-accent-2 shadow-[0_0_10px_rgba(34,197,94,0.6)]" />{title}</h2>
        {subtitle ? <p className="mt-0.5 pl-3 text-[13px] text-ink-3">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function PanelBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-4", className)}>{children}</div>;
}

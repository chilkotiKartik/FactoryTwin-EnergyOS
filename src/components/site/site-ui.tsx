import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Building blocks for the public pages: section shell, eyebrow + title, CTA links. */
export function Section({ id, className, children }: { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("mx-auto max-w-6xl scroll-mt-24 px-5 py-20", className)}>
      {children}
    </section>
  );
}

export function SectionTitle({ eyebrow, title, children, center }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode; center?: boolean }) {
  return (
    <div className={cn("mb-10 max-w-3xl", center && "mx-auto text-center")}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-accent">{eyebrow}</p>
      <h2 className="mt-3 text-[32px] font-semibold leading-tight tracking-tight text-ink sm:text-[38px]">{title}</h2>
      {children ? <p className="mt-4 text-[16px] leading-relaxed text-ink-2">{children}</p> : null}
    </div>
  );
}

export function CtaLink({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "ghost" }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold transition-all duration-200 active:scale-[0.97]",
        variant === "primary" ? "btn-energy shine" : "border border-line-strong bg-surface-2 text-ink backdrop-blur hover:border-accent-2/50 hover:bg-surface-3",
      )}
    >
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

export function Screenshot({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <div className={cn("glass overflow-hidden rounded-2xl border border-line-strong p-1.5", className)}>
      <div className="flex items-center gap-1.5 px-3 py-2" aria-hidden>
        <span className="size-2.5 rounded-full bg-red/70" />
        <span className="size-2.5 rounded-full bg-amber/70" />
        <span className="size-2.5 rounded-full bg-accent/70" />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className="aspect-[16/10] w-full rounded-xl object-cover object-left-top" />
    </div>
  );
}

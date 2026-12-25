import Link from "next/link";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

/** Building blocks for the public pages: section shell, title, links and screenshots. */
export function Section({ id, className, children }: { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("mx-auto max-w-6xl scroll-mt-6 px-4 py-10 sm:px-6", className)}>
      {children}
    </section>
  );
}

export function SectionTitle({ title, children, as: H = "h2" }: { title: React.ReactNode; children?: React.ReactNode; as?: "h1" | "h2" }) {
  return (
    <div className="mb-7 max-w-3xl">
      <H className={cn("poster text-ink", H === "h1" ? "text-[48px] leading-[0.94] sm:text-[72px]" : "text-[36px] leading-none sm:text-[44px]")}>{title}</H>
      {children ? <p className="mt-3 max-w-[62ch] text-[17px] text-ink-2">{children}</p> : null}
    </div>
  );
}

export function CtaLink({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "ghost" | "paper" }) {
  return (
    <Button asChild size="lg" variant={variant === "ghost" ? "secondary" : variant}>
      <Link href={href}>{children}</Link>
    </Button>
  );
}

export function Screenshot({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" className={cn("aspect-[16/10] w-full rounded-md border border-line object-cover object-left-top", className)} />
  );
}

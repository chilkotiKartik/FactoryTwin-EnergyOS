import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/**
 * The page's own heading. The places above already say where you are, so only a page that sits
 * under another one shows a way back: the last crumb that has an address.
 */
export function PageHeader({ title, description, crumbs, actions }: { title: string; description?: React.ReactNode; crumbs?: { label: string; href?: string }[]; actions?: React.ReactNode }) {
  const back = crumbs?.findLast((c) => c.href);
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        {back ? (
          <Link href={back.href!} className="no-print mb-1.5 inline-flex min-h-8 items-center gap-0.5 text-[15px] underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            <ChevronLeft className="-ml-1 size-4" aria-hidden />
            {back.label}
          </Link>
        ) : null}
        <h1 className="condensed text-[34px] font-bold leading-[1.06] sm:text-[44px]">{title}</h1>
        {description ? <p className="mt-2 max-w-[64ch] text-[17px] text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

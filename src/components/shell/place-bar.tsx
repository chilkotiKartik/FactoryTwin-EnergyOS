"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { allowedPages, HOME, PLACES, whereAmI, type PlaceId } from "@/lib/places";

export interface PlaceBarProps {
  counts: { anomalies: number; approvals: number };
  may: { audit: boolean; sim: boolean };
  /** Search, meter state, notifications and account. */
  tools: React.ReactNode;
  /** Factory and day. */
  pickers: React.ReactNode;
}

/** Small line drawings of the real things, for the phone bar. */
const DRAWING: Record<PlaceId, React.ReactNode> = {
  furnace: <path d="M6 4h12M7 4v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V4M4 8h3m-3 4h3m-3 4h3m10-8h3m-3 4h3m-3 4h3M10 9h4v7h-4z" />,
  moulding: <path d="M3 17h18M5 17v3m14-3v3M5 8h14v9H5zM5 12.5h14M10 8V5h4v3" />,
  scrap: <path d="M3 20V9h18v11zM7 20l2-6 3 3 2-5 4 8M12 4l2 3h-4z" />,
  meter: <path d="M5 3h14v18H5zM8 6h8v5H8zM12 11l2-3M8 15h3m2 0h3m-8 3h8" />,
  board: <path d="M3 4h18v13H3zM6 8h5m-3 3h7m-2 3h5M8 17l-2 4m10-4 2 4" />,
  office: <path d="M6 3h9l4 4v14H6zM15 3v4h4M9 11h7m-7 3h7m-7 3h4" />,
};

function Count({ n, word }: { n: number; word: string }) {
  return n ? (
    <span className="num ml-1.5 font-semibold text-amber">
      {n}
      <span className="sr-only"> {word}</span>
    </span>
  ) : null;
}

/** The way round the portal: six places across the top, and the pages of the place you are in below them. */
export function PlaceBar({ counts, may, tools, pickers }: PlaceBarProps) {
  const path = usePathname();
  const here = whereAmI(path);
  const pages = here ? allowedPages(here.place, may) : [];
  const word = { anomalies: "open", approvals: "waiting" } as const;
  const waiting = (id: PlaceId) => (id === "furnace" ? counts.anomalies : id === "board" ? counts.approvals : 0);
  return (
    <div className="no-print">
      <div className="on-steel flex items-center gap-x-2 bg-steel px-4 text-steel-ink lg:gap-x-5 lg:px-7">
        <Link href={HOME} aria-current={path === HOME ? "page" : undefined} className="condensed shrink-0 py-3.5 text-[20px] font-bold leading-none lg:text-[22px]">
          FactoryTwin
        </Link>
        <nav aria-label="Places" className="hidden min-w-0 lg:block">
          <ul className="flex">
            {PLACES.map((p) => {
              const on = here?.place.id === p.id;
              return (
                <li key={p.id}>
                  <Link href={p.pages[0].href} aria-current={on ? "true" : undefined} className={cn("block whitespace-nowrap border-b-4 px-3 pb-2.5 pt-3.5 text-[16px] xl:px-4", on ? "border-crane bg-steel-2 font-semibold" : "border-transparent text-steel-ink-2 hover:bg-steel-2 hover:text-steel-ink")}>
                    {p.label}
                    {waiting(p.id) ? <span className="ml-1.5 inline-block size-2 translate-y-[-1px] rounded-full bg-hold-on-steel" aria-hidden /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-0.5">{tools}</div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 border-b border-line-strong bg-canvas px-4 lg:min-h-12 lg:px-7">
        {pages.length > 1 ? (
          <nav aria-label={`${here!.place.label} pages`} className="order-2 -mx-4 min-w-0 overflow-x-auto px-4 max-lg:basis-[calc(100%+2rem)] lg:order-none lg:mx-0 lg:px-0">
            <ul className="flex gap-x-5">
              {pages.map((p) => (
                <li key={p.href}>
                  <Link
                    href={p.href}
                    aria-current={here!.page.href === p.href ? "page" : undefined}
                    className={cn("block whitespace-nowrap border-b-[3px] pb-2.5 pt-3 text-[16px] leading-tight", here!.page.href === p.href ? "border-ink font-semibold" : "border-transparent text-ink-2 hover:border-line-strong hover:text-ink")}
                  >
                    {p.label}
                    {p.count ? <Count n={counts[p.count]} word={word[p.count]} /> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <div className="flex min-w-0 items-center gap-x-1 max-lg:basis-full max-lg:justify-between lg:ml-auto">{pickers}</div>
      </div>

      <nav aria-label="Places" className="on-steel fixed inset-x-0 bottom-0 z-40 bg-steel pb-[env(safe-area-inset-bottom)] text-steel-ink lg:hidden">
        <ul className="grid grid-cols-6">
          {PLACES.map((p) => {
            const on = here?.place.id === p.id;
            return (
              <li key={p.id}>
                <Link href={p.pages[0].href} aria-current={on ? "true" : undefined} className={cn("relative grid min-h-14 place-items-center content-center gap-0.5 border-t-4 text-[13px] leading-tight", on ? "border-crane bg-steel-2 font-semibold" : "border-transparent text-steel-ink-2")}>
                  <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.7]" aria-hidden>
                    {DRAWING[p.id]}
                  </svg>
                  {p.short}
                  {waiting(p.id) ? <span className="absolute right-[24%] top-1.5 size-2 rounded-full bg-hold-on-steel" aria-hidden /> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

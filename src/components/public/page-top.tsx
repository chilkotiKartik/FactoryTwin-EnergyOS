import { cn } from "@/lib/cn";

const GROUND = {
  sky: "bg-[var(--poster-sky)]",
  yellow: "bg-[var(--poster-yellow)]",
  paper: "bg-paper",
};

/** The top of a public page: a poster line, one sentence, and a drawing standing on the bottom edge. */
export function PageTop({ title, children, art, ground }: { title: string; children: React.ReactNode; art?: React.ReactNode; ground: keyof typeof GROUND }) {
  return (
    <div className={cn("border-b-[6px] border-[var(--poster-ink)] text-[var(--poster-ink)]", GROUND[ground])}>
      <div className="mx-auto grid max-w-6xl items-end gap-x-10 gap-y-6 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="pb-2 pt-10 lg:py-14">
          <h1 className="poster text-[54px] leading-[0.92] sm:text-[84px]">{title}</h1>
          <p className="mt-4 max-w-[52ch] text-[19px]">{children}</p>
        </div>
        {art}
      </div>
    </div>
  );
}

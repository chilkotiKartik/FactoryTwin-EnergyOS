import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/server/auth/session-next";
import { can, type Permission } from "@/server/permissions";
import type { Screen } from "@/lib/live-state";
import { CrewPhone } from "./crew";

export const LIVE_PAGES: { screen: Screen; href: string; name: string; needs: Permission; css: string }[] = [
  { screen: "FURNACE", href: "/live/furnace", name: "Furnace", needs: "heat.write", css: "" },
  { screen: "MOULDING", href: "/live/moulding", name: "Moulding", needs: "mould.write", css: "p-m" },
  { screen: "SUPERVISOR", href: "/live/supervisor", name: "Supervisor", needs: "recommendation.decide", css: "p-s" },
];

export async function liveActor(next: string) {
  const actor = await currentActor();
  if (!actor) redirect(`/login?next=${next}`);
  if (actor.mustChangePassword) redirect("/account?first=1");
  return actor;
}

/**
 * The page around one screen. It is kept on the phone for use without signal, so it must
 * not contain anything about the plant or the person: only which screens the role may open.
 */
export async function LivePage({ screen }: { screen: Screen }) {
  const page = LIVE_PAGES.find((p) => p.screen === screen)!;
  const { role } = await liveActor(page.href);
  if (!can(role, page.needs)) redirect("/live");
  const mine = LIVE_PAGES.filter((p) => can(role, p.needs));
  return (
    <div className="crew">
      <h1 className="sr-only">Live shift, {page.name.toLowerCase()}</h1>
      <nav className="ways" aria-label="Live shift screens">
        {mine.length > 1
          ? mine.map((p) => (
              <a key={p.href} href={p.href} aria-current={p.screen === screen ? "page" : undefined}>
                {p.name}
              </a>
            ))
          : null}
        <Link href="/dashboard" prefetch={false}>
          {mine.length > 1 ? "Office" : "Office pages"}
        </Link>
      </nav>
      <CrewPhone screen={screen} />
    </div>
  );
}

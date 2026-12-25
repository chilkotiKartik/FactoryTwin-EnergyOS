import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { PageTop } from "@/components/public/page-top";
import { PosterWall } from "@/components/cartoon/poster-wall";

export const metadata: Metadata = { title: "Posters for the canteen wall" };

export default async function Posters() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <div className="no-print">
        <PageTop title="Six posters for the canteen wall" ground="paper">
          The cheapest fix is often a reminder. Print any of these on A4 and put it where the shift gets its tea.
        </PageTop>
      </div>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 print:p-0">
        <PosterWall />
      </div>
    </PublicShell>
  );
}

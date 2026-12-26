import { redirect } from "next/navigation";
import { LIVE_PAGES, liveActor } from "@/components/live/live-page";
import { can } from "@/server/permissions";

const PICTURE = { FURNACE: "furnace-melting", MOULDING: "moulding", SUPERVISOR: "board" } as const;

/** Furnace and moulding crews go straight to their own screen. Everybody else chooses. */
export default async function LiveHome() {
  const { role } = await liveActor("/live");
  if (role === "OPERATOR") redirect("/live/furnace");
  if (role === "MOULDER") redirect("/live/moulding");
  const mine = LIVE_PAGES.filter((p) => can(role, p.needs));
  return (
    <div className="crew">
      <div className="plain">
        <h1>Live shift</h1>
        <p>{mine.length ? "Which phone is this?" : "Your role does not take part in the running shift. You can try it in the practice shift."}</p>
        {mine.map((p) => (
          <a key={p.href} className="pick" href={p.href}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/foundry/${PICTURE[p.screen]}.webp`} alt="" width={1800} height={420} />
            <b>{p.name}</b>
          </a>
        ))}
        <a className="go light" href="/live/practice">
          Practice shift
        </a>
        <a className="go light" href="/dashboard">
          Back to the office pages
        </a>
      </div>
    </div>
  );
}

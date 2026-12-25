import type { Metadata } from "next";
import Link from "next/link";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { PageTop } from "@/components/public/page-top";
import { Person } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";
import { CtaLink } from "@/components/site/site-ui";

export const metadata: Metadata = { title: "Questions" };

const link = "underline underline-offset-4";

const GROUPS: { title: string; items: { q: string; a: React.ReactNode }[] }[] = [
  {
    title: "On the shop floor",
    items: [
      { q: "Can it switch my furnace on or off?", a: "No. It has no connection that could do that. It reads the meter and the heat log, and suggests start times. People run the furnace." },
      { q: "What if the plan is wrong for my shift?", a: "Reject it and say why. The reason is kept with the plan. You can also change the mould times or the dispatch time and run it again." },
      { q: "Will it change the order of my heats?", a: "No. The order, the weights and the products stay as you planned them. Only the start times move." },
      { q: "What if no plan fits the day?", a: "It says so, and names the limit that is in the way. It won't bend a limit to give you an answer." },
    ],
  },
  {
    title: "About the numbers",
    items: [
      { q: "Are the savings on this site real?", a: "No. They come from a simulated foundry, and every page that shows them says so. The app has not been tested in a working plant yet." },
      { q: "How does it know what a heat should use?", a: "It learns from your recent heats: how much was poured, whether the furnace was cold, and how long the metal was held. A few bad heats can't pull the expected figure up." },
      { q: "Is there a chatbot making this up?", a: "No. The expected energy comes from a fitted formula and the plan from an exact search over start times. The same inputs always give the same answer." },
      { q: "What happens when the meter drops out?", a: "The missing minutes stay missing. If there are too many, the advice pauses until the data is good enough." },
      { q: "Are the electricity rates right for my state?", a: "Not until you enter them. The sample rates are assumptions. Put in the rates from your own tariff order before you trust a figure in rupees." },
    ],
  },
  {
    title: "Trying it",
    items: [
      { q: "What does it cost to try?", a: "Nothing. The sandbox is free and there is no paid version. It was built for a hackathon." },
      { q: "Can other people see my sandbox?", a: "Other visitors can't. Your sandbox belongs to your account, and the server checks that on every request. The shared demo logins are different: anyone can use those." },
      {
        q: "Can I use my own meter file?",
        a: (
          <>
            You can load a CSV with a time and a power reading on each row, one reading a minute.{" "}
            <a href="/samples/meter-sample-with-errors.csv" download className={link}>
              The sample file
            </a>{" "}
            shows the layout, with a few deliberate mistakes so you can see how they are caught.
          </>
        ),
      },
      {
        q: "Can I connect it to other software?",
        a: (
          <>
            Yes, there is a JSON API and a way to send meter readings in. They have been tested with made-up data, not with a real meter. The details are in{" "}
            <Link href="/architecture" className={link}>
              Architecture &amp; API
            </Link>
            .
          </>
        ),
      },
    ],
  },
];

export default async function Questions() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <PageTop
        title="Fair questions"
        ground="paper"
        art={
          <Drawing viewBox="6 20 260 410" className="hidden w-[210px] lg:block">
            <Person who="owner" />
          </Drawing>
        }
      >
        The ones an owner asks over tea, answered without a sales pitch.
      </PageTop>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {GROUPS.map((g) => (
          <section key={g.title} className="grid gap-x-12 gap-y-4 border-b border-line-strong py-10 lg:grid-cols-[300px_minmax(0,1fr)]" aria-label={g.title}>
            <h2 className="poster text-[36px] leading-[0.95] sm:text-[44px]">{g.title}</h2>
            <dl className="space-y-7">
              {g.items.map((i) => (
                <div key={i.q}>
                  <dt className="text-[20px] font-semibold leading-snug">{i.q}</dt>
                  <dd className="mt-1.5 max-w-[66ch] text-[17px] text-ink-2">{i.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <div className="pt-10">
          <CtaLink href={signedIn ? "/dashboard" : "/register"}>{signedIn ? "Open dashboard" : "Look around yourself"}</CtaLink>
        </div>
      </div>
    </PublicShell>
  );
}

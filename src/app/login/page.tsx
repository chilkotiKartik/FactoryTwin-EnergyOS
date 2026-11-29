import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Factory } from "lucide-react";
import { currentActor } from "@/server/auth/session-next";
import { HeroTrace } from "@/components/fx/hero-trace";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await currentActor()) redirect("/dashboard");
  const showDemo = (process.env.SEED_DEMO_USERS ?? "true") !== "false";
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-shell/40 p-10 text-shell-ink backdrop-blur-sm lg:flex">
        <div aria-hidden className="float-slow pointer-events-none absolute -left-24 top-1/3 size-80 rounded-full bg-accent/20 blur-[100px]" />
        <div aria-hidden className="float-slow pointer-events-none absolute -right-10 bottom-10 size-72 rounded-full bg-accent-2/20 blur-[100px] [animation-delay:-4s]" />
        <div className="relative flex items-center gap-2.5 text-white">
          <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-accent via-emerald-500 to-accent-2 text-[#04130b] shadow-[0_0_30px_-4px_rgba(34,197,94,0.8)]">
            <Factory className="size-5" aria-hidden />
          </div>
          <span className="text-[16px] font-semibold tracking-tight">
            FactoryTwin <span className="text-gradient">EnergyOS</span>
          </span>
        </div>
        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-amber-mark/30 bg-amber-mark/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-amber">
            <span aria-hidden className="live-dot !size-1.5" /> Challenge 04 · Smart Manufacturing
          </p>
          <h1 className="text-gradient mt-4 text-[38px] font-semibold leading-[1.12] tracking-tight">Know what every heat should have used — and plan the next shift around it.</h1>
          <div className="mt-8 rounded-2xl border border-line bg-white/[0.02] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <HeroTrace />
          </div>
          <ol className="stagger mt-8 grid grid-cols-2 gap-x-6 gap-y-3 text-[14px]">
            {["Link meter energy to each heat", "Explain overruns from the trace", "Optimise start times within limits", "Supervisor approves or rejects", "Record the outcome", "Verify against a stated baseline"].map((s, i) => (
              <li key={s} className="flex gap-2.5">
                <span className="num mt-px font-mono text-[12px] font-semibold text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="relative max-w-lg text-[12px] text-shell-muted">
          Recommendation only. Nothing in this application sends commands to plant equipment. The demonstration factory runs on synthetic data and is labelled as such everywhere.
        </p>
      </section>
      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="glass stagger w-full max-w-sm rounded-2xl border border-line-strong p-7">
          <h2 className="text-[24px] font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-[14px] text-ink-2">Use your factory account.</p>
          <LoginForm />
          {showDemo ? (
            <div className="mt-7 rounded-xl border border-line bg-surface-2 p-4">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">Demo accounts (synthetic factory)</p>
              <p className="mt-1 text-[12px] text-ink-3">
                {process.env.COOKIE_SECURE === "true" ? (
                  <>Password: ask the team for the demo password.</>
                ) : (
                  <>
                    Password for all: <code className="font-mono text-ink">{process.env.DEMO_PASSWORD ?? "energyos-demo"}</code>
                  </>
                )}
              </p>
              <ul className="mt-2 space-y-1 text-[13px]">
                {[
                  ["supervisor@foundry-a.test", "Supervisor: runs, approves"],
                  ["owner@foundry-a.test", "Owner: everything, two factories"],
                  ["analyst@foundry-a.test", "Analyst: analyses, cannot approve"],
                  ["operator@foundry-a.test", "Operator: logs heats"],
                  ["owner@foundry-b.test", "Other tenant (Foundry B only)"],
                ].map(([e, r]) => (
                  <li key={e} className="flex flex-col">
                    <code className="font-mono text-[12px] text-ink">{e}</code>
                    <span className="text-[12px] text-ink-3">{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}

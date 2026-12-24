"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, CircleDashed, OctagonAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { Evidence } from "@/components/ui/badge";

export interface Stage {
  key: string;
  title: string;
  metric: string;
  detail: string;
  state: "done" | "attention" | "blocked" | "waiting";
  href: string;
  evidence?: string;
}

const STATE = {
  done: { icon: CheckCircle2, cls: "text-teal glow-teal", ring: "border-teal/30 bg-gradient-to-b from-teal/[0.07] to-transparent", num: "border-teal/60 bg-teal/15 text-teal", label: "Done" },
  attention: { icon: TriangleAlert, cls: "text-amber glow-amber", ring: "border-amber-mark/50 bg-gradient-to-b from-amber-mark/[0.1] to-transparent shadow-[0_0_30px_-10px_rgba(245,158,11,0.55)]", num: "pulse-ring border-amber-mark bg-amber-mark/20 text-amber", label: "Needs attention" },
  blocked: { icon: OctagonAlert, cls: "text-red", ring: "border-red/45 bg-gradient-to-b from-red/[0.08] to-transparent shadow-[0_0_30px_-10px_rgba(239,68,68,0.5)]", num: "pulse-ring border-red bg-red/20 text-red", label: "Blocked" },
  waiting: { icon: CircleDashed, cls: "text-ink-3", ring: "border-line border-dashed", num: "border-line-strong text-ink-3", label: "Not reached" },
} as const;

/**
 * Signature view: the seven steps from meter reading to verified outcome, each
 * driven by persisted records. Progress reflects what has actually happened.
 */
export function DecisionLoop({ stages }: { stages: Stage[] }) {
  const reduce = useReducedMotion();
  const reached = stages.reduce((acc, s, i) => (s.state !== "waiting" ? i : acc), -1);
  const progress = stages.length > 1 ? Math.max(0, reached) / (stages.length - 1) : 0;
  return (
    <div className="relative">
      <div className="absolute left-[7%] right-[7%] top-[24px] hidden h-0.5 rounded-full bg-line xl:block" aria-hidden>
        <motion.div
          className="relative h-full origin-left rounded-full bg-gradient-to-r from-accent via-teal to-accent-2 shadow-[0_0_12px_rgba(34,211,238,0.7)]"
          initial={reduce ? false : { scaleX: 0 }}
          animate={{ scaleX: progress }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        >
          <span className="flow absolute inset-0 rounded-full" />
        </motion.div>
      </div>
      <ol className="relative grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {stages.map((s, i) => {
          const st = STATE[s.state];
          const Icon = st.icon;
          return (
            <motion.li
              key={s.key}
              initial={reduce ? false : { opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 26, delay: reduce ? 0 : 0.07 * i }}
            >
              <Link
                href={s.href}
                className={cn("tile group flex h-full cursor-pointer flex-col gap-1.5 rounded-xl border bg-surface-solid/60 p-3 backdrop-blur", st.ring)}
                aria-label={`Step ${i + 1}, ${s.title}: ${s.metric}. ${st.label}.`}
              >
                <div className="flex items-center gap-2">
                  <span className={cn("num grid size-6 place-items-center rounded-full border text-[11px] font-semibold", st.num)}>{i + 1}</span>
                  <Icon className={cn("size-4", st.cls)} aria-hidden />
                  <span className="sr-only">{st.label}</span>
                </div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-3">{s.title}</p>
                <p className="num text-[14px] font-semibold leading-snug text-ink transition-colors group-hover:text-white">{s.metric}</p>
                <p className="text-[12px] leading-snug text-ink-3">{s.detail}</p>
                {s.evidence && s.evidence !== "NO_DATA" ? <Evidence label={s.evidence} className="mt-auto self-start" /> : null}
              </Link>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

import { and, desc, eq, isNotNull, inArray } from "drizzle-orm";
import { Suspense } from "react";
import { getDb, isEphemeralDemoDb } from "@/db/client";
import { anomalies, heats, recommendations } from "@/db/schema";
import type { Actor } from "@/server/context";
import { dataMode } from "@/server/services/analytics";
import { selectedDay } from "@/server/day";
import { bandData } from "@/server/foundry";
import { MachineBand } from "@/components/foundry/machine-band";
import { PlaceBar } from "@/components/shell/place-bar";
import { Pickers, Tools } from "@/components/shell/topbar";
import { can } from "@/server/permissions";
import { CommandPalette } from "@/components/shell/command-palette";
import { WelcomeToast } from "@/components/shell/welcome-toast";

/** What every page of the portal stands in: the simulated-data note, the places, and the factory and day. */
export async function PortalFrame({ actor, children }: { actor: Actor; children: React.ReactNode }) {
  const db = getDb();
  const [mode, { day, days }, pending, high, openAnoms] = await Promise.all([
    dataMode(db, actor),
    selectedDay(actor),
    db
      .select({ id: recommendations.id, summary: recommendations.summary, version: recommendations.version, createdAt: recommendations.createdAt })
      .from(recommendations)
      .where(and(eq(recommendations.factoryId, actor.factory.id), eq(recommendations.status, "PENDING")))
      .orderBy(desc(recommendations.createdAt))
      .limit(5),
    db
      .select({ id: anomalies.id, heatId: anomalies.heatId, explanation: anomalies.explanation, heatNo: heats.heatNo, dayDate: heats.dayDate })
      .from(anomalies)
      .innerJoin(heats, eq(heats.id, anomalies.heatId))
      .where(and(eq(anomalies.factoryId, actor.factory.id), eq(anomalies.status, "OPEN"), isNotNull(anomalies.severity), inArray(anomalies.severity, ["HIGH"])))
      .orderBy(desc(heats.startAt))
      .limit(5),
    db
      .select({ heatId: anomalies.heatId })
      .from(anomalies)
      .where(and(eq(anomalies.factoryId, actor.factory.id), eq(anomalies.status, "OPEN"), isNotNull(anomalies.severity))),
  ]);
  const dayHeats = day
    ? await db
        .select({ id: heats.id, heatNo: heats.heatNo, holdingMinutes: heats.holdingMinutes })
        .from(heats)
        .where(and(eq(heats.factoryId, actor.factory.id), eq(heats.dayDate, day)))
        .orderBy(heats.startAt)
    : [];
  const flagged = new Set(openAnoms.map((a) => a.heatId));
  const notifications = [
    ...pending.map((p) => ({ id: p.id, kind: "approval" as const, title: `Recommendation v${p.version} awaits a decision`, body: p.summary, href: `/recommendations/${p.id}` })),
    ...high.map((a) => ({ id: a.id, kind: "anomaly" as const, title: `${a.heatNo} on ${a.dayDate}: used much more than expected`, body: a.explanation, href: `/heats/${a.heatId}` })),
  ];
  return (
    <div className="portal min-h-dvh bg-canvas text-ink">
      {actor.factory.isSimulation ? (
        <p role="note" className="no-print bg-steel-2 px-4 py-1.5 text-[14px] text-steel-ink lg:px-6">
          Demo with simulated data. It is not a record of a real foundry{isEphemeralDemoDb() ? ", and changes reset" : ""}.
        </p>
      ) : null}
      <PlaceBar
        counts={{ anomalies: openAnoms.length, approvals: pending.length }}
        may={{ audit: can(actor.role, "audit.view"), sim: actor.factory.isSimulation }}
        tools={<Tools actor={{ name: actor.name, email: actor.email, role: actor.role }} factoryName={actor.factory.name} mode={mode} timeZone={actor.factory.timeZone} notifications={notifications} />}
        pickers={<Pickers factories={actor.memberships} activeFactoryId={actor.factory.id} day={day} days={days} />}
      />
      <CommandPalette
        canSeeAudit={can(actor.role, "audit.view")}
        isSimulation={actor.factory.isSimulation}
        heats={dayHeats.map((h) => ({ ...h, flagged: flagged.has(h.id) }))}
        day={day}
        days={days}
        factories={actor.memberships}
        activeFactoryId={actor.factory.id}
      />
      <Suspense fallback={null}>
        <WelcomeToast />
      </Suspense>
      <MachineBand data={bandData(actor, day)} />
      <main id="main" className="print-full mx-auto w-full min-w-0 max-w-[1440px] px-4 pb-28 pt-6 lg:px-7 lg:pb-16">
        {children}
      </main>
    </div>
  );
}

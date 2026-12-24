"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Info,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Table as TableIcon,
  TrendingDown,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  evaluateSchedule,
  type ConstraintCheck,
  type OptimizerInput,
  type ScheduledHeat,
} from "@/domain/optimizer";
import { ScheduleGantt, type GanttItem } from "@/components/charts/schedule-gantt";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { fmt, hhmm, inr, pct, signed } from "@/lib/format";
import { cn } from "@/lib/cn";
import { buildWhatIfCsv } from "@/lib/what-if-csv";

export interface ScheduleSandboxProps {
  input: OptimizerInput;
  currentStarts: number[];
  recommendedStarts: number[] | null;
  bands: {
    startMin: number;
    endMin: number;
    kind: string;
    label: string;
    ratePaise: number;
  }[];
  deadlineMin: number;
  downtime: { fromMin: number; toMin: number; reason: string }[];
  planDate: string;
  isSimulation: boolean;
  canExport: boolean;
  /** Inputs changed since the last run, so that run's recommendation no longer applies. */
  stale: boolean;
}

const toGantt = (items: ScheduledHeat[]): GanttItem[] =>
  items.map((i) => ({
    label: i.label,
    startMin: i.startMin,
    meltEndMin: i.meltEndMin,
    tapMin: i.tapMin,
    holdMin: i.holdMin,
    mouldReadyMin: i.mouldReadyMin,
    cold: i.cold,
    meltKwh: i.meltKwh,
    holdKwh: i.holdKwh,
    costPaise: i.costPaise,
  }));

export function ScheduleSandbox({
  input,
  currentStarts,
  recommendedStarts,
  bands,
  deadlineMin,
  downtime,
  planDate,
  isSimulation,
  canExport,
  stale,
}: ScheduleSandboxProps) {
  const [activeTab, setActiveTab] = useState<"workbench" | "table">("workbench");

  // Current practice evaluation (baseline)
  const currentEval = useMemo(
    () => evaluateSchedule(input, currentStarts),
    [input, currentStarts],
  );

  // Recommended evaluation (if optimal run exists)
  const recEval = useMemo(
    () => (recommendedStarts ? evaluateSchedule(input, recommendedStarts) : null),
    [input, recommendedStarts],
  );

  // Active Sandbox Starts
  const [starts, setStarts] = useState<number[]>(
    () => recommendedStarts ?? currentStarts,
  );

  // Master offset for shifting whole train
  const [shiftOffset, setShiftOffset] = useState<number>(0);

  // Re-evaluate on every starts change
  const sandboxEval = useMemo(
    () => evaluateSchedule(input, starts),
    [input, starts],
  );

  // Heat adjustment callbacks
  const updateHeatStart = useCallback((index: number, newMin: number) => {
    setStarts((prev) => {
      const copy = [...prev];
      copy[index] = Math.max(0, Math.min(1435, Math.round(newMin / 5) * 5));
      return copy;
    });
  }, []);

  const adjustHeat = useCallback((index: number, deltaMin: number) => {
    setStarts((prev) => {
      const copy = [...prev];
      const target = copy[index] + deltaMin;
      copy[index] = Math.max(0, Math.min(1435, Math.round(target / 5) * 5));
      return copy;
    });
  }, []);

  const shiftAll = useCallback((deltaMin: number) => {
    setStarts((prev) =>
      prev.map((s) => Math.max(0, Math.min(1435, Math.round((s + deltaMin) / 5) * 5))),
    );
    setShiftOffset((prev) => prev + deltaMin);
  }, []);

  const resetToRecommended = useCallback(() => {
    if (recommendedStarts) {
      setStarts(recommendedStarts);
      setShiftOffset(0);
      toast.success("Loaded algorithm recommended schedule");
    }
  }, [recommendedStarts]);

  const resetToCurrent = useCallback(() => {
    setStarts(currentStarts);
    setShiftOffset(0);
    toast.success("Reset to current practice schedule");
  }, [currentStarts]);

  const alignToMoulds = useCallback(() => {
    setStarts((prev) => {
      let prevTap: number | null = null;
      return input.heats.map((h, k) => {
        const ready = h.mouldReadyMin;
        const cold = prevTap === null || prev[k] - prevTap > input.process.coldGapMinutes;
        const melt =
          Math.ceil((input.process.nominalMeltMinutes * h.chargeKg) / input.furnace.capacityKg) +
          (cold ? input.process.coldExtraMinutes : 0);
        let ideal = ready ? ready - melt : prev[k];
        if (prevTap !== null && ideal < prevTap + input.process.turnaroundMinutes) {
          ideal = prevTap + input.process.turnaroundMinutes;
        }
        ideal = Math.max(input.furnace.availableFromMin, Math.round(ideal / 5) * 5);
        prevTap = Math.max(ideal + melt, ready ?? 0);
        return ideal;
      });
    });
    setShiftOffset(0);
    toast.success("Aligned heat start times with mould readiness");
  }, [input]);

  // Export CSV (exploration only: approval happens on the recommendation page)
  const downloadCsv = () => {
    if (!sandboxEval.feasible) return;
    const { filename, csv } = buildWhatIfCsv(sandboxEval, { planDate, isSimulation });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("What-if draft exported. It is not an approved schedule.");
  };

  // Delta calculations vs Current Practice
  const costDelta = sandboxEval.totals.costPaise - currentEval.totals.costPaise;
  const costPct =
    currentEval.totals.costPaise > 0
      ? (costDelta / currentEval.totals.costPaise) * 100
      : 0;

  const kwhDelta = sandboxEval.totals.kwh - currentEval.totals.kwh;
  const holdDelta = sandboxEval.totals.holdMinutes - currentEval.totals.holdMinutes;

  const currentSec =
    currentEval.totals.tonnesPoured > 0
      ? currentEval.totals.kwh / currentEval.totals.tonnesPoured
      : 0;
  const sandboxSec =
    sandboxEval.totals.tonnesPoured > 0
      ? sandboxEval.totals.kwh / sandboxEval.totals.tonnesPoured
      : 0;
  const secDelta = sandboxSec - currentSec;

  // Failing checks
  const failingChecks = useMemo(
    () => sandboxEval.checks.filter((c) => c.status === "FAIL"),
    [sandboxEval.checks],
  );

  // Time window bounds for Gantt
  const allItems = [
    ...currentEval.items,
    ...(recEval ? recEval.items : []),
    ...sandboxEval.items,
  ];
  const from = Math.max(
    0,
    Math.floor((Math.min(...allItems.map((i) => Math.min(i.startMin, i.mouldReadyMin ?? 1440)), 360) - 30) / 60) * 60,
  );
  const to = Math.min(
    1440,
    Math.ceil((Math.max(...allItems.map((i) => i.tapMin), deadlineMin) + 30) / 60) * 60,
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Top Banner & Control Deck */}
      <Panel className="border-blue/30 bg-blue-soft/20">
        <PanelHeader
          title={
            <div className="flex flex-wrap items-center gap-2">
              <SlidersHorizontal className="size-4 text-blue" />
              <span>Interactive What-If Schedule Sandbox</span>
              {sandboxEval.feasible ? (
                <Badge tone="teal">all constraints pass</Badge>
              ) : (
                <Badge tone="red">{failingChecks.length} constraint violation(s)</Badge>
              )}
            </div>
          }
          subtitle="Explore schedule trade-offs by shifting heats across solar and peak tariff bands. Every physical, mould, turnaround, and deadline constraint is re-evaluated instantaneously."
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex rounded-md border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab("workbench")}
                  className={cn(
                    "flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors",
                    activeTab === "workbench"
                      ? "bg-gradient-to-r from-accent to-accent-2 font-semibold text-on-accent"
                      : "text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <SlidersHorizontal className="size-3.5" />
                  Workbench
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("table")}
                  className={cn(
                    "flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors",
                    activeTab === "table"
                      ? "bg-gradient-to-r from-accent to-accent-2 font-semibold text-on-accent"
                      : "text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <TableIcon className="size-3.5" />
                  Schedule Table
                </button>
              </div>

              {recommendedStarts ? (
                <Button size="sm" variant="secondary" onClick={resetToRecommended}>
                  <Sparkles className="size-3.5 text-teal" />
                  Optimum
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" onClick={alignToMoulds}>
                <Clock className="size-3.5 text-blue" />
                Mould Align
              </Button>
              {canExport ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={downloadCsv}
                  disabled={!sandboxEval.feasible}
                  title={sandboxEval.feasible ? "Exports a draft marked as not approved" : "Fix the failing constraints before exporting"}
                >
                  <Download className="size-3.5 text-ink-3" />
                  What-if CSV
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" onClick={resetToCurrent}>
                <RotateCcw className="size-3.5 text-ink-3" />
                Reset
              </Button>
            </div>
          }
        />

        <PanelBody className="flex flex-col gap-4">
          {stale ? (
            <p className="text-[13px] text-amber" role="status">
              Inputs changed since the last run, so its recommended times are not shown here. Re-run the optimiser to get new ones.
            </p>
          ) : null}
          {/* Quick Metrics Comparison Bar */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {/* Cost */}
            <div className="rounded-md border border-line bg-surface p-3">
              <div className="text-[11.5px] font-medium text-ink-3">Energy Cost</div>
              <div className="num mt-0.5 text-[20px] font-semibold text-ink">
                {inr(sandboxEval.totals.costPaise)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[12px]">
                {costDelta < 0 ? (
                  <span className="flex items-center gap-0.5 font-medium text-teal">
                    <TrendingDown className="size-3.5" />
                    −{inr(Math.abs(costDelta))} ({pct(costPct)})
                  </span>
                ) : costDelta > 0 ? (
                  <span className="flex items-center gap-0.5 font-medium text-amber">
                    <TrendingUp className="size-3.5" />
                    +{inr(costDelta)} (+{pct(costPct)})
                  </span>
                ) : (
                  <span className="text-ink-3">matches current practice</span>
                )}
              </div>
            </div>

            {/* SEC */}
            <div className="rounded-md border border-line bg-surface p-3">
              <div className="text-[11.5px] font-medium text-ink-3">Specific Energy (SEC)</div>
              <div className="num mt-0.5 text-[20px] font-semibold text-ink">
                {fmt(sandboxSec, 1)} <span className="text-[12px] font-normal text-ink-3">kWh/t</span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[12px]">
                {secDelta < -0.05 ? (
                  <span className="font-medium text-teal">{signed(secDelta, 1)} kWh/t</span>
                ) : secDelta > 0.05 ? (
                  <span className="font-medium text-amber">+{fmt(secDelta, 1)} kWh/t</span>
                ) : (
                  <span className="text-ink-3">±0.0 kWh/t</span>
                )}
              </div>
            </div>

            {/* Total Holding */}
            <div className="rounded-md border border-line bg-surface p-3">
              <div className="text-[11.5px] font-medium text-ink-3">Holding Duration</div>
              <div
                className={cn(
                  "num mt-0.5 text-[20px] font-semibold",
                  sandboxEval.totals.holdMinutes > 0 ? "text-amber" : "text-teal",
                )}
              >
                {fmt(sandboxEval.totals.holdMinutes)}{" "}
                <span className="text-[12px] font-normal text-ink-3">min</span>
              </div>
              <div className="mt-1 text-[12px]">
                {holdDelta < 0 ? (
                  <span className="font-medium text-teal">{signed(holdDelta)} min vs current</span>
                ) : holdDelta > 0 ? (
                  <span className="font-medium text-amber">+{fmt(holdDelta)} min holding</span>
                ) : (
                  <span className="text-ink-3">same as current</span>
                )}
              </div>
            </div>

            {/* Constraint Status */}
            <div
              className={cn(
                "rounded-md border p-3",
                sandboxEval.feasible
                  ? "border-teal/30 bg-teal-soft/30"
                  : "border-red/30 bg-red-soft/30",
              )}
            >
              <div className="text-[11.5px] font-medium text-ink-3">Feasibility Status</div>
              <div className="mt-1 flex items-center gap-1.5">
                {sandboxEval.feasible ? (
                  <>
                    <CheckCircle2 className="size-4 text-teal" />
                    <span className="text-[14px] font-semibold text-teal">Feasible Schedule</span>
                  </>
                ) : (
                  <>
                    <XCircle className="size-4 text-red" />
                    <span className="text-[14px] font-semibold text-red">
                      {failingChecks.length} Conflict{failingChecks.length > 1 ? "s" : ""}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-1 text-[11.5px] text-ink-3 truncate">
                {sandboxEval.feasible
                  ? "All 8 shopfloor constraints pass"
                  : failingChecks[0]?.label ?? "Review errors below"}
              </div>
            </div>
          </div>

          {/* Master Train Shift Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-blue" />
              <span className="text-[13px] font-medium text-ink">Shift Entire Train:</span>
              <span className="num text-[12px] text-ink-3">
                {shiftOffset === 0
                  ? "Original alignment"
                  : `${shiftOffset > 0 ? "+" : ""}${shiftOffset} min shift`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Button size="sm" variant="secondary" onClick={() => shiftAll(-30)}>
                −30m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftAll(-15)}>
                −15m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftAll(-5)}>
                −5m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftAll(+5)}>
                +5m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftAll(+15)}>
                +15m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftAll(+30)}>
                +30m
              </Button>
            </div>
          </div>
        </PanelBody>
      </Panel>

      {/* Live Gantt Chart: Current vs Algorithm vs Sandbox */}
      <Panel>
        <PanelHeader
          title="Schedule Timeline"
          subtitle="Top = Current Practice · Middle = Algorithm Recommended · Bottom = What-If Sandbox (Blue bars highlight active slider adjustments)"
        />
        <PanelBody>
          <ScheduleGantt
            rows={[
              {
                key: "cur",
                label: "Current practice",
                sublabel: `${currentEval.items.length} heats`,
                items: toGantt(currentEval.items),
                tone: "current",
              },
              ...(recEval
                ? [
                    {
                      key: "rec",
                      label: "Recommended",
                      sublabel: `${recEval.items.length} heats`,
                      items: toGantt(recEval.items),
                      tone: "recommended" as const,
                    },
                  ]
                : []),
              {
                key: "sandbox",
                label: "What-If Sandbox",
                sublabel: sandboxEval.feasible ? "Feasible" : "Check failing",
                items: toGantt(sandboxEval.items),
                tone: "sandbox",
              },
            ]}
            tariffBands={bands}
            deadlineMin={deadlineMin}
            downtime={downtime}
            fromMin={from}
            toMin={to}
            ariaLabel="Live sandbox schedule gantt comparison"
          />
        </PanelBody>
      </Panel>

      {/* Constraint Failures Warning Alert */}
      {failingChecks.length > 0 ? (
        <Panel className="border-red/40 bg-red-soft/20">
          <PanelHeader
            title="Blocking Constraint Violations"
            subtitle="The customized schedule violates shopfloor limits. Adjust timings until all checks pass."
          />
          <PanelBody>
            <ul className="flex flex-col gap-2">
              {failingChecks.map((c) => (
                <li
                  key={c.id}
                  className="flex items-start gap-2.5 rounded-md border border-red/30 bg-surface px-3.5 py-2.5"
                >
                  <XCircle className="mt-0.5 size-4 shrink-0 text-red" />
                  <div>
                    <span className="text-[13px] font-semibold text-red">{c.label}</span>
                    <p className="text-[12.5px] text-ink-2">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      ) : null}

      {/* Tab 1: Interactive Heat Adjusters */}
      {activeTab === "workbench" ? (
        <Panel>
          <PanelHeader
            title="Heat Timing & Holding Adjusters"
            subtitle="Tweak each heat's start minute to observe how it impacts turnaround, mould waiting, and tariff band placement."
          />
          <div className="@container divide-y divide-line border-t border-line">
            {sandboxEval.items.map((it, idx) => {
              const cur = currentEval.items[idx];
              const isHolding = it.holdMin > 0;
              const diffWithPrev =
                idx > 0
                  ? it.startMin -
                    (sandboxEval.items[idx - 1].tapMin + input.process.turnaroundMinutes)
                  : null;

              return (
                <div
                  key={it.key}
                  className={cn(
                    "flex flex-col gap-3 p-4 transition-colors @[700px]:flex-row @[700px]:items-center @[700px]:justify-between",
                    isHolding ? "bg-amber-soft/10" : "hover:bg-surface-2",
                  )}
                >
                  {/* Heat Identity */}
                  <div className="flex min-w-[200px] flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink text-[14px]">{it.label}</span>
                      <Badge>{it.chargeKg} kg</Badge>
                      {it.cold ? <Badge tone="blue">cold start</Badge> : null}
                      {isHolding ? (
                        <Badge tone="amber">holds {it.holdMin}m</Badge>
                      ) : (
                        <Badge tone="teal">0m hold</Badge>
                      )}
                    </div>
                    <div className="text-[12px] text-ink-3">
                      Mould {it.mouldSet ? `#${it.mouldSet}` : "—"} ready:{" "}
                      <span className="font-medium text-ink-2">
                        {it.mouldReadyMin !== null ? hhmm(it.mouldReadyMin) : "Anytime"}
                      </span>
                      {diffWithPrev !== null && diffWithPrev < 0 ? (
                        <span className="ml-2 font-medium text-red">
                          Overlaps prior tap by {Math.abs(diffWithPrev)}m!
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Interactive Slider and Stepper Buttons */}
                  <div className="flex flex-1 max-w-md flex-col gap-1.5 px-2">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>
                        Start: <strong className="text-ink text-[13px]">{hhmm(it.startMin)}</strong>
                      </span>
                      <span>
                        Melt end: <strong className="text-ink">{hhmm(it.meltEndMin)}</strong> → Tap:{" "}
                        <strong className="text-ink">{hhmm(it.tapMin)}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={input.furnace.availableFromMin}
                        max={Math.min(1435, input.deadlineMin)}
                        step={5}
                        value={it.startMin}
                        onChange={(e) => updateHeatStart(idx, Number(e.target.value))}
                        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-line accent-blue"
                      />
                    </div>
                  </div>

                  {/* Quick Step Buttons */}
                  <div className="grid w-fit grid-cols-4 gap-1 @[700px]:grid-cols-2 @[820px]:grid-cols-4">
                    <Button size="sm" variant="secondary" onClick={() => adjustHeat(idx, -15)}>
                      −15m
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => adjustHeat(idx, -5)}>
                      −5m
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => adjustHeat(idx, +5)}>
                      +5m
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => adjustHeat(idx, +15)}>
                      +15m
                    </Button>
                  </div>

                  {/* Energy & Cost Breakdown */}
                  <div className="min-w-[140px] text-right text-[12px]">
                    <div className="num font-semibold text-ink text-[13.5px]">
                      {inr(it.costPaise)}
                    </div>
                    <div className="num text-ink-3">
                      {fmt(it.meltKwh + it.holdKwh, 1)} kWh
                      {cur && cur.costPaise !== it.costPaise ? (
                        <span
                          className={cn(
                            "ml-1 font-medium",
                            it.costPaise < cur.costPaise ? "text-teal" : "text-amber",
                          )}
                        >
                          ({it.costPaise < cur.costPaise ? "−" : "+"}
                          {inr(Math.abs(it.costPaise - cur.costPaise))})
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : (
        /* Tab 2: Detailed Comparison Table */
        <Panel>
          <PanelHeader
            title="Heat-by-Heat Comparison Table"
            subtitle="Current Practice vs What-If Sandbox Schedule"
          />
          <Table className="[&_td]:px-2 [&_th]:px-2">
            <thead>
              <tr>
                <Th>Heat</Th>
                <Th align="right">Mould Ready</Th>
                <Th align="right">Start (Now → Sandbox)</Th>
                <Th align="right">Tap (Now → Sandbox)</Th>
                <Th align="right">Hold Min</Th>
                <Th align="right">kWh</Th>
                <Th align="right">Cost</Th>
              </tr>
            </thead>
            <tbody>
              {sandboxEval.items.map((sb, i) => {
                const c = currentEval.items[i];
                const moved = c && c.startMin !== sb.startMin;
                return (
                  <tr key={i}>
                    <Td className="font-medium">
                      {sb.label}
                      {sb.cold ? (
                        <span className="ml-1.5 text-[11px] font-normal text-blue">cold start</span>
                      ) : null}
                    </Td>
                    <Td align="right">{hhmm(sb.mouldReadyMin)}</Td>
                    <Td align="right">
                      <span className="text-ink-3">{hhmm(c?.startMin)}</span> →{" "}
                      <span className={moved ? "font-semibold text-blue" : ""}>
                        {hhmm(sb.startMin)}
                      </span>
                    </Td>
                    <Td align="right">
                      <span className="text-ink-3">{hhmm(c?.tapMin)}</span> → {hhmm(sb.tapMin)}
                    </Td>
                    <Td align="right">
                      <span className="text-ink-3">{fmt(c?.holdMin)}</span> →{" "}
                      <span className={sb.holdMin > 0 ? "text-amber font-semibold" : "text-teal"}>
                        {fmt(sb.holdMin)}
                      </span>
                    </Td>
                    <Td align="right">
                      <span className="text-ink-3">
                        {fmt(c ? c.meltKwh + c.holdKwh : null, 1)}
                      </span>{" "}
                      → {fmt(sb.meltKwh + sb.holdKwh, 1)}
                    </Td>
                    <Td align="right">
                      <span className="text-ink-3">{inr(c?.costPaise)}</span> →{" "}
                      <span className={sb.costPaise < (c?.costPaise ?? 0) ? "text-teal font-semibold" : ""}>
                        {inr(sb.costPaise)}
                      </span>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Panel>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Loader2, Plus, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { saveActualBillAction, saveBillConfigAction } from "@/app/actions";
import { whatIf, type BillConfig, type BillUsage } from "@/domain/bill";
import { hhmmToMinute } from "@/domain/time";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { NumField, toNum, toNumOrNull } from "@/components/ui/num-field";
import { useAct } from "@/components/ui/use-act";
import { fmt, hhmm, inrRupees } from "@/lib/format";

/** Change the contract, power factor, peak and timing and see the same month's bill move. */
export function BillWhatIf({ config, usage, monthName }: { config: BillConfig; usage: BillUsage; monthName: string }) {
  const now = { contractKva: config.contractKva, powerFactor: config.powerFactor, peakCutKva: 0, shiftPct: 0 };
  const [w, setW] = useState(now);
  const before = whatIf(config, usage, now);
  const after = whatIf(config, usage, w);
  const change = after.total - before.total;
  const maxCut = Math.max(0, Math.round(usage.mdKva / 2 / 5) * 5);
  const rows = [
    { id: "contractKva" as const, label: "Contract demand", min: 50, max: Math.max(1000, Math.ceil((config.contractKva * 1.5) / 50) * 50), step: 5, show: `${fmt(w.contractKva)} kVA`, note: "What you agree with the utility. You need their approval to change it." },
    { id: "powerFactor" as const, label: "Power factor", min: 0.8, max: 1, step: 0.01, show: w.powerFactor.toFixed(2), note: "Capacitors raise it. You then draw fewer kVA for the same work." },
    { id: "peakCutKva" as const, label: "Take off the highest peak", min: 0, max: maxCut, step: 5, show: `${fmt(w.peakCutKva)} kVA`, note: "For example by not melting at full power while another large load starts." },
    { id: "shiftPct" as const, label: "Move evening use to solar hours", min: 0, max: 100, step: 5, show: `${w.shiftPct}%`, note: "Share of the dearest time zone moved to the cheapest one." },
  ];
  const lines = after.lines.map((l) => ({ ...l, diff: l.amount - (before.lines.find((b) => b.id === l.id)?.amount ?? 0) })).filter((l) => Math.abs(l.diff) >= 1);
  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2" data-testid="what-if">
      <div className="flex flex-col gap-5">
        {rows.map((r) => (
          <div key={r.id}>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={`wi-${r.id}`} className="text-[15px] font-medium">
                {r.label}
              </label>
              <output htmlFor={`wi-${r.id}`} className="num text-[15px] font-semibold">
                {r.show}
              </output>
            </div>
            <input id={`wi-${r.id}`} type="range" min={r.min} max={r.max} step={r.step} value={w[r.id]} onChange={(e) => setW({ ...w, [r.id]: Number(e.target.value) })} className="mt-1 h-8 w-full accent-(--ink)" />
            <p className="text-[14px] text-ink-3">{r.note}</p>
          </div>
        ))}
      </div>
      <div>
        <p className="text-[15px] text-ink-2">{monthName} would cost</p>
        <p className="num text-[34px] font-semibold leading-tight" data-testid="what-if-total">
          {inrRupees(after.total)}
        </p>
        <p className={`num text-[16px] ${change < -0.5 ? "text-teal" : change > 0.5 ? "text-red" : "text-ink-3"}`}>{Math.abs(change) < 0.5 ? "Same as now" : `${inrRupees(Math.abs(change))} ${change < 0 ? "less" : "more"} than now`}</p>
        {lines.length ? (
          <ul className="mt-4 text-[14.5px]">
            {lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-4 border-b border-line py-1.5">
                <span className="text-ink-2">{l.label}</span>
                <span className="num">
                  {l.diff > 0 ? "+" : "−"}
                  {inrRupees(Math.abs(l.diff))}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="num mt-4 text-[14.5px] text-ink-3">
          Billed demand {fmt(after.billingKva)} kVA. Minimum {fmt(after.floorKva)} kVA. {after.excessKva > 0 ? `${fmt(after.excessKva)} kVA over contract.` : "Within contract."}
        </p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => setW(now)}>
          Back to now
        </Button>
      </div>
    </div>
  );
}

export function ActualBillForm({ month, initial }: { month: string; initial: { total: number; kwh: number | null; maxDemandKva: number | null; note: string } | null }) {
  const { pending, act } = useAct();
  const [f, setF] = useState({ total: initial ? String(initial.total) : "", kwh: initial?.kwh?.toString() ?? "", md: initial?.maxDemandKva?.toString() ?? "", note: initial?.note ?? "" });
  return (
    <Form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const total = toNum(f.total);
        if (!(total > 0)) return void toast.error("Enter the total from the bill.");
        act(() => saveActualBillAction({ month, total, kwh: toNumOrNull(f.kwh), maxDemandKva: toNumOrNull(f.md), note: f.note }), "Bill saved.");
      }}
    >
      <NumField id="ab-total" label="Bill total (₹)" value={f.total} onChange={(total) => setF({ ...f, total })} min={0} />
      <NumField id="ab-md" label="Highest demand (kVA)" value={f.md} onChange={(md) => setF({ ...f, md })} min={0} hint="Printed on the bill. Optional." />
      <NumField id="ab-kwh" label="Units (kWh)" value={f.kwh} onChange={(kwh) => setF({ ...f, kwh })} min={0} hint="Optional." />
      <Field label="Note" htmlFor="ab-note">
        <Input id="ab-note" value={f.note} maxLength={300} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save bill
        </Button>
      </div>
    </Form>
  );
}

const NUMS = [
  ["contractKva", "Contract demand (kVA)"],
  ["demandRate", "Demand charge (₹ per kVA a month)"],
  ["energyRate", "Energy charge (₹ per kVAh)"],
  ["wheelingRate", "Wheeling charge (₹ per kVAh)"],
  ["fuelRate", "Fuel adjustment (₹ per kVAh)"],
  ["dutyPct", "Electricity duty (%)"],
  ["saleTaxRate", "Tax on sale (₹ per kWh)"],
  ["floorPct", "Lowest billed demand (% of contract)"],
  ["excessPct", "Extra charge above contract (% of demand charge)"],
  ["powerFactor", "Power factor"],
  ["otherKva", "Other plant load (kVA)"],
] as const;

export function BillSettings({ config, revision }: { config: BillConfig; revision: number }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const init = () => ({
    n: Object.fromEntries(NUMS.map(([k]) => [k, String(config[k])])) as Record<(typeof NUMS)[number][0], string>,
    otherFrom: hhmm(config.otherFromMin),
    otherTo: hhmm(config.otherToMin),
    from: hhmm(config.demandFromMin),
    to: hhmm(config.demandToMin),
    windowMin: String(config.windowMin),
    singleShift: config.singleShift,
    dutyOnExcess: config.dutyOnExcess,
    zones: config.zones.map((z, i) => ({ key: i, label: z.label, start: hhmm(z.startMin), end: hhmm(z.endMin), summer: String(z.summerPct), winter: String(z.winterPct) })),
    source: config.source,
  });
  const [f, setF] = useState(init);
  const at = (t: string, end = false) => {
    const m = hhmmToMinute(t);
    return end && m === 0 ? 1440 : m;
  };
  const save = () => {
    const bad = NUMS.find(([k]) => Number.isNaN(toNum(f.n[k])));
    if (bad) return void toast.error(`Enter a number for “${bad[1]}”.`);
    const windowMin = Number(f.windowMin);
    const next = {
      ...config,
      ...Object.fromEntries(NUMS.map(([k]) => [k, toNum(f.n[k])])),
      otherFromMin: at(f.otherFrom),
      otherToMin: at(f.otherTo, true),
      demandFromMin: at(f.from),
      demandToMin: at(f.to, true),
      windowMin,
      stepMin: windowMin,
      singleShift: f.singleShift,
      dutyOnExcess: f.dutyOnExcess,
      zones: f.zones.map((z) => ({ label: z.label, startMin: at(z.start), endMin: at(z.end, true), summerPct: toNum(z.summer), winterPct: toNum(z.winter) })),
      source: f.source,
    };
    act(() => saveBillConfigAction(next, revision), "Bill rates saved.", () => setOpen(false));
  };
  const zone = (key: number, patch: Partial<(typeof f.zones)[number]>) => setF({ ...f, zones: f.zones.map((z) => (z.key === key ? { ...z, ...patch } : z)) });
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setF(init());
        setOpen(v);
      }}
      wide
      title="Bill rates"
      description="Copy these from your latest bill. They change this page only. Schedule costs use the Tariffs page."
      trigger={
        <Button variant="secondary">
          <SlidersHorizontal /> Edit rates
        </Button>
      }
    >
      <Form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {NUMS.map(([k, label]) => (
            <NumField key={k} id={`bc-${k}`} label={label} value={f.n[k]} onChange={(v) => setF({ ...f, n: { ...f.n, [k]: v } })} />
          ))}
          <Field label="Demand is averaged over" htmlFor="bc-window">
            <Select id="bc-window" value={f.windowMin} onChange={(e) => setF({ ...f, windowMin: e.target.value })}>
              <option value="30">30 minutes</option>
              <option value="15">15 minutes</option>
            </Select>
          </Field>
          <Field label="Other load runs from" htmlFor="bc-of">
            <Input id="bc-of" type="time" required value={f.otherFrom} onChange={(e) => setF({ ...f, otherFrom: e.target.value })} />
          </Field>
          <Field label="Other load runs until" htmlFor="bc-ot">
            <Input id="bc-ot" type="time" required value={f.otherTo} onChange={(e) => setF({ ...f, otherTo: e.target.value })} />
          </Field>
          <Field label="Demand counts from" htmlFor="bc-df">
            <Input id="bc-df" type="time" required value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          </Field>
          <Field label="Demand counts until" htmlFor="bc-dt">
            <Input id="bc-dt" type="time" required value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          </Field>
        </div>
        <div className="flex flex-col gap-2 text-[15px]">
          <label className="flex min-h-10 items-center gap-3">
            <input type="checkbox" className="size-5" checked={f.singleShift} onChange={(e) => setF({ ...f, singleShift: e.target.checked })} />
            Registered as a single-shift plant (demand charged at 60%)
          </label>
          <label className="flex min-h-10 items-center gap-3">
            <input type="checkbox" className="size-5" checked={f.dutyOnExcess} onChange={(e) => setF({ ...f, dutyOnExcess: e.target.checked })} />
            Duty is charged on the penalty too
          </label>
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[16px] font-semibold">Time zones</legend>
          {f.zones.map((z) => (
            <div key={z.key} className="grid grid-cols-2 items-end gap-2 border-b border-line pb-3 sm:grid-cols-[1.6fr_1fr_1fr_1fr_1fr_auto]">
              <Field label="Name" htmlFor={`z-l-${z.key}`} className="col-span-2 sm:col-span-1">
                <Input id={`z-l-${z.key}`} value={z.label} onChange={(e) => zone(z.key, { label: e.target.value })} />
              </Field>
              <Field label="From" htmlFor={`z-s-${z.key}`}>
                <Input id={`z-s-${z.key}`} type="time" required value={z.start} onChange={(e) => zone(z.key, { start: e.target.value })} />
              </Field>
              <Field label="Until" htmlFor={`z-e-${z.key}`}>
                <Input id={`z-e-${z.key}`} type="time" required value={z.end} onChange={(e) => zone(z.key, { end: e.target.value })} />
              </Field>
              <NumField id={`z-su-${z.key}`} label="Apr–Sep %" value={z.summer} onChange={(summer) => zone(z.key, { summer })} />
              <NumField id={`z-wi-${z.key}`} label="Oct–Mar %" value={z.winter} onChange={(winter) => zone(z.key, { winter })} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${z.label || "zone"}`} onClick={() => setF({ ...f, zones: f.zones.filter((x) => x.key !== z.key) })}>
                <Trash2 />
              </Button>
            </div>
          ))}
          {f.zones.length < 6 ? (
            <div>
              <Button type="button" variant="secondary" size="sm" onClick={() => setF({ ...f, zones: [...f.zones, { key: Math.max(0, ...f.zones.map((z) => z.key)) + 1, label: "", start: "00:00", end: "06:00", summer: "0", winter: "0" }] })}>
                <Plus /> Add a time zone
              </Button>
            </div>
          ) : null}
        </fieldset>
        <Field label="Where these rates come from" htmlFor="bc-src">
          <Input id="bc-src" value={f.source} maxLength={400} onChange={(e) => setF({ ...f, source: e.target.value })} />
        </Field>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Save rates
          </Button>
        </div>
      </Form>
    </Dialog>
  );
}

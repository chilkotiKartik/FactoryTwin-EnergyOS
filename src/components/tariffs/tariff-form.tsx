"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Building2, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createTariffAction, previewRateAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input, Select, Textarea } from "@/components/ui/field";

type P = { kind: "PEAK" | "SOLAR" | "OFFPEAK"; label: string; start: string; end: string; rate: string };

/** Prefixed to a preset's source note: these rates have not been checked against the published orders. */
const PRESET_NOTE = "Illustrative preset, NOT checked against the published order. Confirm the rates and add the case number or URL.";

const DISCOM_PRESETS = [
  {
    label: "MSEDCL HT-I (Kolhapur)",
    name: "MSEDCL HT-I Industrial (MERC 2024-25)",
    normalRate: 8.15,
    source: "MERC Tariff Order for MSEDCL FY 2024-25, HT-I Industrial. 09-18 Solar rebate -₹1.50, 18-22 Peak surcharge +₹1.20, 22-06 Night rebate -₹1.50.",
    periods: [
      { kind: "SOLAR" as const, label: "Solar Hours", start: "09:00", end: "18:00", rate: "6.65" },
      { kind: "PEAK" as const, label: "Evening Peak", start: "18:00", end: "22:00", rate: "9.35" },
      { kind: "OFFPEAK" as const, label: "Night Off-Peak", start: "22:00", end: "06:00", rate: "6.65" },
    ],
  },
  {
    label: "BESCOM HT-2a (Belgaum)",
    name: "BESCOM HT-2a Industrial (KERC 2024)",
    normalRate: 7.8,
    source: "KERC Tariff Order HT-2a Industrial. Morning Peak 06-10 +₹1.00, Solar Day 10-18 -₹1.00, Evening Peak 18-22 +₹1.00, Night 22-06 -₹1.25.",
    periods: [
      { kind: "PEAK" as const, label: "Morning Peak", start: "06:00", end: "10:00", rate: "8.80" },
      { kind: "SOLAR" as const, label: "Solar Day", start: "10:00", end: "18:00", rate: "6.80" },
      { kind: "PEAK" as const, label: "Evening Peak", start: "18:00", end: "22:00", rate: "8.80" },
      { kind: "OFFPEAK" as const, label: "Night Off-Peak", start: "22:00", end: "06:00", rate: "6.55" },
    ],
  },
  {
    label: "TANGEDCO HT-IIA (Coimbatore)",
    name: "TANGEDCO HT-IIA Industrial (TNERC)",
    normalRate: 8.4,
    source: "TNERC Tariff Order for HT-IIA Industrial. 06-09 & 18-21 Peak +20%, 22-05 Night Off-Peak -5%.",
    periods: [
      { kind: "PEAK" as const, label: "Morning Peak", start: "06:00", end: "09:00", rate: "10.08" },
      { kind: "PEAK" as const, label: "Evening Peak", start: "18:00", end: "21:00", rate: "10.08" },
      { kind: "OFFPEAK" as const, label: "Night Concession", start: "22:00", end: "05:00", rate: "7.98" },
    ],
  },
  {
    label: "UGVCL HTP-I (Rajkot)",
    name: "UGVCL HTP-I Industrial (GERC)",
    normalRate: 7.65,
    source: "GERC Tariff Order HTP-I Industrial. Peak 07-11 & 18-22 +₹0.85/kWh, Night 22-06 -₹0.40/kWh.",
    periods: [
      { kind: "PEAK" as const, label: "Morning Peak", start: "07:00", end: "11:00", rate: "8.50" },
      { kind: "PEAK" as const, label: "Evening Peak", start: "18:00", end: "22:00", rate: "8.50" },
      { kind: "OFFPEAK" as const, label: "Night Concession", start: "22:00", end: "06:00", rate: "7.25" },
    ],
  },
];

export function TariffForm({ initial, defaultEffective }: { initial: { name: string; normalRate: number; periods: P[] }; defaultEffective: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(initial.name);
  const [eff, setEff] = useState(defaultEffective);
  const [normal, setNormal] = useState(String(initial.normalRate));
  const [evidence, setEvidence] = useState<"ASSUMPTION" | "VERIFIED">("ASSUMPTION");
  const [source, setSource] = useState("");
  const [periods, setPeriods] = useState<P[]>(initial.periods);
  const upd = (i: number, k: keyof P, v: string) => setPeriods(periods.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const applyPreset = (preset: (typeof DISCOM_PRESETS)[number]) => {
    setName(preset.name);
    setNormal(String(preset.normalRate));
    setEvidence("ASSUMPTION");
    setSource(`${PRESET_NOTE} ${preset.source}`);
    setPeriods(preset.periods);
    toast.success(`Loaded illustrative rates for ${preset.label}. Check them against the tariff order.`);
  };

  return (
    <Form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createTariffAction({ name, effectiveFrom: eff, normalRate: Number(normal), evidence, sourceNote: source, periods: periods.map((p) => ({ ...p, rate: Number(p.rate) })) });
          if (!r.ok) return void toast.error(r.message);
          toast.success("New tariff version saved. Pending recommendations were marked stale.");
          router.refresh();
        });
      }}
    >
      {/* 1-Click State DISCOM Presets */}
      <div className="rounded-md border border-line bg-surface-2 p-3">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
          <Building2 className="size-3.5 text-blue" />
          <span>Foundry cluster tariff presets (illustrative, saved as assumptions):</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DISCOM_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="rounded border border-line bg-surface px-2.5 py-1 text-[13.5px] font-medium text-ink-2 hover:border-ink hover:text-ink"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-[13.5px] font-medium text-ink-2 sm:col-span-1">
          Name
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-[13.5px] font-medium text-ink-2">
          Effective from (factory time)
          <Input type="datetime-local" value={eff} onChange={(e) => setEff(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-[13.5px] font-medium text-ink-2">
          Normal rate ₹/kWh
          <Input inputMode="decimal" value={normal} onChange={(e) => setNormal(e.target.value)} required />
        </label>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[13.5px] font-semibold text-ink-3">Time-of-day windows (outside them the normal rate applies)</p>
          <Button type="button" size="sm" variant="ghost" onClick={() => setPeriods([...periods, { kind: "OFFPEAK", label: "Night", start: "22:00", end: "06:00", rate: normal }])}>
            <Plus /> Add window
          </Button>
        </div>
        <ul className="@container flex flex-col gap-2">
          {periods.map((p, i) => (
            <li key={i} className="grid grid-cols-2 gap-2 @2xl:grid-cols-[110px_minmax(0,1fr)_76px_76px_76px_36px]">
              <Select value={p.kind} onChange={(e) => upd(i, "kind", e.target.value)} aria-label="Window type">
                <option value="SOLAR">Solar</option>
                <option value="PEAK">Peak</option>
                <option value="OFFPEAK">Off-peak</option>
              </Select>
              <Input value={p.label} onChange={(e) => upd(i, "label", e.target.value)} aria-label="Window label" />
              <Input value={p.start} onChange={(e) => upd(i, "start", e.target.value)} aria-label="Start HH:MM" />
              <Input value={p.end} onChange={(e) => upd(i, "end", e.target.value)} aria-label="End HH:MM" />
              <Input value={p.rate} onChange={(e) => upd(i, "rate", e.target.value)} aria-label="Rate ₹/kWh" />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove window" onClick={() => setPeriods(periods.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[13.5px] text-ink-3">Windows may cross midnight (e.g. 22:00–06:00) but must not overlap. End is exclusive.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
        <label className="flex flex-col gap-1 text-[13.5px] font-medium text-ink-2">
          Evidence
          <Select value={evidence} onChange={(e) => setEvidence(e.target.value as typeof evidence)}>
            <option value="ASSUMPTION">Assumption</option>
            <option value="VERIFIED">Verified (source required)</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-[13.5px] font-medium text-ink-2">
          Source (tariff order, clause, URL)
          <Textarea value={source} onChange={(e) => setSource(e.target.value)} className="min-h-9" placeholder="e.g. MERC tariff order Case No. …, HT-I industrial ToD clause" />
        </label>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null} Save as new version
        </Button>
      </div>
    </Form>
  );
}

export function RatePreview({ defaultValue }: { defaultValue: string }) {
  const [v, setV] = useState(defaultValue);
  const [res, setRes] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[13.5px] font-medium text-ink-2">
        Date and time (factory zone)
        <Input type="datetime-local" value={v} onChange={(e) => setV(e.target.value)} className="w-56" />
      </label>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await previewRateAction(v);
            if (!r.ok) return void setRes(r.message ?? "Error");
            setRes(r.data ? `₹${(r.data.ratePaise / 100).toFixed(2)}/kWh · ${r.data.label} · tariff v${r.data.version}` : "No tariff version is in force at that time.");
          })
        }
      >
        Check rate
      </Button>
      {res ? (
        <p className="num basis-full text-[15px] font-medium text-ink" role="status">
          {res}
        </p>
      ) : null}
    </div>
  );
}

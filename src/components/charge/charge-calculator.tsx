"use client";

import { useState } from "react";
import { Loader2, Plus, Save, SlidersHorizontal, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { deleteChargeMixAction, saveChargeMixAction, saveChargeSettingsAction } from "@/app/actions";
import { cheapestMix, computeCharge, ELEMENTS, GRADES, type ChargeLine, type ChargeResult, type ChargeSettings } from "@/domain/charge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { NumField, toNum, toNumOrNull } from "@/components/ui/num-field";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Table, Td, Th } from "@/components/ui/table";
import { useAct } from "@/components/ui/use-act";
import { fmt, inrRupees } from "@/lib/format";

export interface SavedMix {
  id: string;
  name: string;
  gradeId: string;
  lines: ChargeLine[];
  result: ChargeResult;
  date: string;
}

const START: Record<string, number> = { steel: 0.4, returns: 0.45, pig: 0.15 };

export function ChargeCalculator({ settings, revision, capacityKg, mixes, canEdit }: { settings: ChargeSettings; revision: number; capacityKg: number; mixes: SavedMix[]; canEdit: boolean }) {
  const { pending, act } = useAct();
  const [gradeId, setGradeId] = useState(GRADES[0].id);
  const [kg, setKg] = useState<Record<string, string>>(() => {
    const known = settings.materials.filter((m) => START[m.id]);
    return known.length === 3 ? Object.fromEntries(known.map((m) => [m.id, String(Math.round(START[m.id] * capacityKg))])) : { [settings.materials[0].id]: String(capacityKg) };
  });
  const [name, setName] = useState("");
  const grade = GRADES.find((g) => g.id === gradeId)!;
  const lines = settings.materials.map((m) => ({ materialId: m.id, kg: Math.max(0, toNum(kg[m.id] ?? "") || 0) }));
  const r = computeCharge(settings, grade, lines);
  const total = lines.reduce((s, l) => s + l.kg, 0);
  const over = total > capacityKg + 0.01;
  const priced = settings.materials.some((m) => m.price !== null) && settings.additives.every((a) => a.price !== null);
  const load = (l: ChargeLine[]) => setKg(Object.fromEntries(l.map((x) => [x.materialId, String(Math.round(x.kg * 10) / 10)])));

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel>
        <PanelHeader title="What goes in" subtitle={`The furnace holds ${fmt(capacityKg)} kg.`} actions={canEdit ? <MaterialSettings settings={settings} revision={revision} /> : null} />
        <PanelBody className="flex flex-col gap-4">
          <Field label="Grade" htmlFor="grade" hint={grade.note}>
            <Select id="grade" value={gradeId} onChange={(e) => setGradeId(e.target.value)}>
              {GRADES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col">
            {settings.materials.map((m) => {
              const share = total > 0 ? (100 * (toNum(kg[m.id] ?? "") || 0)) / total : 0;
              return (
                <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-3 border-b border-line py-2.5">
                  <label htmlFor={`kg-${m.id}`} className="min-w-0">
                    <span className="block text-[15px] font-medium">{m.name}</span>
                    <span className="num block text-[14px] text-ink-3">
                      C {m.C} Si {m.Si} Mn {m.Mn}
                      {m.price !== null ? `, ${inrRupees(m.price, 2)}/kg` : ""}
                      {share > m.maxPct + 0.05 ? <span className="text-red"> Over your {m.maxPct}% limit</span> : null}
                    </span>
                  </label>
                  <span className="flex items-center gap-2">
                    <Input id={`kg-${m.id}`} type="number" min={0} step="any" inputMode="decimal" value={kg[m.id] ?? ""} placeholder="0" onChange={(e) => setKg({ ...kg, [m.id]: e.target.value })} className="text-right" />
                    <span className="text-[14px] text-ink-3">kg</span>
                  </span>
                </div>
              );
            })}
          </div>
          <p className={`num text-[15px] ${over ? "text-red" : "text-ink-2"}`}>
            {fmt(total)} kg charged. {over ? `${fmt(total - capacityKg)} kg too much for the furnace.` : r ? `About ${fmt(r.liquidKg)} kg of liquid iron.` : ""}
          </p>
          <div>
            <Button
              variant="secondary"
              disabled={!priced}
              data-testid="cheapest"
              onClick={() => {
                const best = cheapestMix(settings, grade, capacityKg);
                if (!best) return void toast.error("No mix of these materials reaches the grade. Raise a limit or add a cleaner material.");
                load(best.lines);
                toast.success(`Cheapest of ${fmt(best.tried)} mixes loaded.`);
              }}
            >
              <Wand2 /> Find the cheapest mix that fits
            </Button>
            <p className="mt-2 text-[14px] text-ink-3">{priced ? "Tries every split in 5% steps within your limits, alloys included." : "Enter prices for your materials and alloys to use this."}</p>
          </div>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader title="What comes out" subtitle="Before any sample. The spectrometer always decides." actions={r ? <Badge tone={r.ok ? "teal" : "amber"}>{r.ok ? "Reaches the grade" : "Outside the grade"}</Badge> : null} />
        <PanelBody className="flex flex-col gap-5">
          {r ? (
            <>
              <Table flush>
                <thead>
                  <tr>
                    <Th>Element</Th>
                    <Th align="right">Scrap gives</Th>
                    <Th align="right">After alloys</Th>
                    <Th align="right">Furnace range</Th>
                  </tr>
                </thead>
                <tbody>
                  {r.chemistry.map((c) => (
                    <tr key={c.element} data-testid={`el-${c.element}`}>
                      <Td className="font-medium">{c.element}</Td>
                      <Td align="right">{fmt(c.base, 3)}%</Td>
                      <Td align="right" className={c.status === "OK" ? "" : "font-semibold text-red"}>
                        {fmt(c.final, 3)}%{c.status === "OK" ? "" : c.status === "HIGH" ? " high" : " low"}
                      </Td>
                      <Td align="right" className="text-ink-3">
                        {c.min !== null && c.max !== null ? `${fmt(c.min, 2)}–${fmt(c.max, 2)}%` : c.max !== null ? `up to ${fmt(c.max, 2)}%` : "none set"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {r.chemistry.some((c) => c.advice) ? (
                <ul className="flex flex-col gap-1 text-[14.5px]">
                  {r.chemistry
                    .filter((c) => c.advice)
                    .map((c) => (
                      <li key={c.element}>
                        <span className="font-semibold">{c.element}:</span> {c.advice}
                      </li>
                    ))}
                </ul>
              ) : null}
              <div>
                <h3 className="text-[16px] font-semibold">Weigh out</h3>
                {r.additions.length ? (
                  <ul className="mt-1 text-[15px]" data-testid="additions">
                    {r.additions.map((a) => (
                      <li key={a.additive.id} className="flex justify-between gap-4 border-b border-line py-2">
                        <span>
                          {a.additive.name}
                          <span className="ml-2 text-[14px] text-ink-3">
                            {a.additive.contentPct}% {a.additive.element}, {a.additive.recoveryPct}% recovered
                          </span>
                        </span>
                        <span className="num font-semibold">{fmt(a.kg, 1)} kg</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[15px] text-ink-3">No alloys needed.</p>
                )}
              </div>
              <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-[15px]">
                <dt className="text-ink-2">Carbon equivalent, C + (Si + P)/3</dt>
                <dd className="num text-right font-semibold">{fmt(r.ce, 2)}%</dd>
                <dt className="text-ink-2">Thermal-analysis version, C + Si/4 + P/2</dt>
                <dd className="num text-right">{fmt(r.liquidusCe, 2)}%</dd>
                <dt className="text-ink-2">Manganese needed for the sulphur</dt>
                <dd className="num text-right">{fmt(r.mnForSulphur, 2)}%</dd>
                <dt className="text-ink-2">Cost of the charge</dt>
                <dd className="num text-right">{r.cost === null ? "Prices missing" : inrRupees(r.cost)}</dd>
                <dt className="text-ink-2">Cost per tonne of liquid iron</dt>
                <dd className="num text-right font-semibold" data-testid="cost-per-tonne">
                  {r.costPerTonne === null ? "Prices missing" : inrRupees(r.costPerTonne)}
                </dd>
              </dl>
              {canEdit ? (
                <Form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(() => saveChargeMixAction({ name, gradeId, lines }), "Mix saved.", () => setName(""));
                  }}
                >
                  <Field label="Save this mix as" htmlFor="mix-name" className="min-w-0 flex-1">
                    <Input id="mix-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
                  </Field>
                  <Button type="submit" disabled={pending || name.trim().length < 2}>
                    {pending ? <Loader2 className="animate-spin" /> : <Save />} Save mix
                  </Button>
                </Form>
              ) : null}
            </>
          ) : (
            <p className="text-[15px] text-ink-3">Enter a weight for at least one material.</p>
          )}
        </PanelBody>
      </Panel>

      <Panel className="xl:col-span-2">
        <PanelHeader title="Saved mixes" subtitle="Figures are frozen as saved, with the prices and scrap analysis of that day." />
        <PanelBody>
          {mixes.length ? (
            <Table flush>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Grade</Th>
                  <Th align="right">C</Th>
                  <Th align="right">Si</Th>
                  <Th align="right">₹ per tonne</Th>
                  <Th>Saved</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {mixes.map((m) => (
                  <tr key={m.id}>
                    <Td className="font-medium">{m.name}</Td>
                    <Td>{GRADES.find((g) => g.id === m.gradeId)?.name ?? m.gradeId}</Td>
                    <Td align="right">{fmt(m.result.chemistry.find((c) => c.element === "C")?.final, 2)}</Td>
                    <Td align="right">{fmt(m.result.chemistry.find((c) => c.element === "Si")?.final, 2)}</Td>
                    <Td align="right">{m.result.costPerTonne === null ? "No prices" : inrRupees(m.result.costPerTonne)}</Td>
                    <Td>{m.date}</Td>
                    <Td>
                      <span className="flex justify-end gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setGradeId(m.gradeId);
                            load(m.lines.filter((l) => settings.materials.some((x) => x.id === l.materialId)));
                          }}
                        >
                          Load
                        </Button>
                        {canEdit ? (
                          <Button variant="ghost" size="icon" disabled={pending} aria-label={`Delete ${m.name}`} onClick={() => window.confirm(`Delete the saved mix “${m.name}”?`) && act(() => deleteChargeMixAction(m.id), "Mix deleted.")}>
                            <Trash2 />
                          </Button>
                        ) : null}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-[15px] text-ink-3">None yet. Save the mix above to compare it with others later.</p>
          )}
        </PanelBody>
      </Panel>
    </div>
  );
}

const MCOLS = [...ELEMENTS.map((e) => [e, `${e} %`] as const), ["yieldPct", "Metal yield %"], ["maxPct", "Most of charge %"], ["price", "₹/kg"]] as const;

function MaterialSettings({ settings, revision }: { settings: ChargeSettings; revision: number }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const init = () => ({
    mats: settings.materials.map((m) => ({ id: m.id, name: m.name, v: Object.fromEntries(MCOLS.map(([k]) => [k, m[k] === null ? "" : String(m[k])])) as Record<string, string> })),
    adds: settings.additives.map((a) => ({ ...a, contentPct: String(a.contentPct), recoveryPct: String(a.recoveryPct), price: a.price === null ? "" : String(a.price) })),
    loss: { C: String(settings.meltLossPct.C), Si: String(settings.meltLossPct.Si), Mn: String(settings.meltLossPct.Mn) },
    source: settings.source,
  });
  const [f, setF] = useState(init);
  const save = () => {
    for (const m of f.mats) for (const [k, l] of MCOLS) if (k !== "price" && Number.isNaN(toNum(m.v[k]))) return void toast.error(`Enter a number for ${m.name || "the new material"}: ${l}.`);
    const next = {
      materials: f.mats.map((m) => ({ id: m.id, name: m.name, ...Object.fromEntries(MCOLS.map(([k]) => [k, k === "price" ? toNumOrNull(m.v[k]) : toNum(m.v[k])])) })),
      additives: f.adds.map((a) => ({ ...a, contentPct: toNum(a.contentPct), recoveryPct: toNum(a.recoveryPct), price: toNumOrNull(a.price) })),
      meltLossPct: { C: toNum(f.loss.C), Si: toNum(f.loss.Si), Mn: toNum(f.loss.Mn) },
      source: f.source,
    };
    act(() => saveChargeSettingsAction(next, revision), "Materials saved.", () => setOpen(false));
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setF(init());
        setOpen(v);
      }}
      wide
      title="Materials and prices"
      description="Use your own scrap analysis and supplier certificates. The starting values are typical, not yours."
      trigger={
        <Button variant="secondary" size="sm">
          <SlidersHorizontal /> Materials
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
        {f.mats.map((m, i) => {
          const set = (p: Partial<typeof m>) => setF({ ...f, mats: f.mats.map((x, j) => (j === i ? { ...x, ...p } : x)) });
          return (
            <fieldset key={m.id} className="border-b border-line pb-5">
              <legend className="sr-only">{m.name || "New material"}</legend>
              <div className="flex items-end gap-2">
                <Field label="Material" htmlFor={`m-${m.id}`} className="flex-1">
                  <Input id={`m-${m.id}`} value={m.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                {f.mats.length > 1 ? (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${m.name || "material"}`} onClick={() => setF({ ...f, mats: f.mats.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MCOLS.map(([k, l]) => (
                  <NumField key={k} id={`m-${m.id}-${k}`} label={l} value={m.v[k]} min={0} onChange={(v) => set({ v: { ...m.v, [k]: v } })} />
                ))}
              </div>
            </fieldset>
          );
        })}
        {f.mats.length < 12 ? (
          <div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setF({ ...f, mats: [...f.mats, { id: `m${Date.now().toString(36)}`, name: "", v: { C: "", Si: "", Mn: "", S: "", P: "", yieldPct: "96", maxPct: "30", price: "" } }] })}>
              <Plus /> Add a material
            </Button>
          </div>
        ) : null}
        <div>
          <h3 className="text-[16px] font-semibold">Alloys</h3>
          {f.adds.map((a, i) => {
            const set = (p: Partial<typeof a>) => setF({ ...f, adds: f.adds.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <div key={a.id} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Field label={`For ${a.element}`} htmlFor={`a-${a.id}`} className="col-span-2 sm:col-span-1">
                  <Input id={`a-${a.id}`} value={a.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                <NumField id={`a-${a.id}-c`} label={`${a.element} content %`} value={a.contentPct} onChange={(contentPct) => set({ contentPct })} />
                <NumField id={`a-${a.id}-r`} label="Recovered %" value={a.recoveryPct} onChange={(recoveryPct) => set({ recoveryPct })} />
                <NumField id={`a-${a.id}-p`} label="₹/kg" value={a.price} onChange={(price) => set({ price })} />
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(["C", "Si", "Mn"] as const).map((e) => (
            <NumField key={e} id={`loss-${e}`} label={`${e} lost in melting %`} value={f.loss[e]} onChange={(v) => setF({ ...f, loss: { ...f.loss, [e]: v } })} />
          ))}
        </div>
        <Field label="Where these values come from" htmlFor="cs-src">
          <Input id="cs-src" value={f.source} maxLength={400} onChange={(e) => setF({ ...f, source: e.target.value })} />
        </Field>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Save materials
          </Button>
        </div>
      </Form>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import { Loader2, Ruler, Save } from "lucide-react";
import { toast } from "sonner";
import { recordLiningCheckAction, retireLiningAction, startLiningAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { NumField, toNum, toNumOrNull } from "@/components/ui/num-field";
import { useAct } from "@/components/ui/use-act";

export function LiningCheckForm({ liningId, defaultDay, minDay }: { liningId: string; defaultDay: string; minDay: string }) {
  const { pending, act } = useAct();
  const [f, setF] = useState({ day: defaultDay, mm: "", position: "", note: "" });
  return (
    <Form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const minMm = toNum(f.mm);
        if (!(minMm > 0)) return void toast.error("Enter the thinnest reading in millimetres.");
        act(() => recordLiningCheckAction({ liningId, day: f.day, minMm, position: f.position, note: f.note }), "Check recorded.", () => setF({ ...f, mm: "", note: "" }));
      }}
    >
      <Field label="Day" htmlFor="lc-day">
        <Input id="lc-day" type="date" required min={minDay} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
      </Field>
      <NumField id="lc-mm" label="Thinnest reading (mm)" value={f.mm} min={0} onChange={(mm) => setF({ ...f, mm })} />
      <Field label="Where" htmlFor="lc-pos">
        <Input id="lc-pos" list="lining-places" required value={f.position} maxLength={80} onChange={(e) => setF({ ...f, position: e.target.value })} />
        <datalist id="lining-places">
          {["Slag line", "Bottom corner", "Coil centre", "Spout side", "Back wall"].map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </Field>
      <Field label="Note" htmlFor="lc-note">
        <Input id="lc-note" value={f.note} maxLength={300} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Ruler />} Record check
        </Button>
      </div>
    </Form>
  );
}

export function RetireLiningButton({ liningId, name, defaultDay, minDay }: { liningId: string; name: string; defaultDay: string; minDay: string }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ day: defaultDay, reason: "" });
  return (
    <Dialog open={open} onOpenChange={setOpen} title={`${name} is out`} description="This closes the lining's record. It cannot be reopened." trigger={<Button variant="secondary">Record removal</Button>}>
      <Form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => retireLiningAction({ liningId, ...f }), "Lining closed.", () => setOpen(false));
        }}
      >
        <Field label="Last day in use" htmlFor="rl-day">
          <Input id="rl-day" type="date" required min={minDay} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
        </Field>
        <Field label="Why it came out" htmlFor="rl-reason">
          <Textarea id="rl-reason" required value={f.reason} maxLength={300} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        </Field>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Close this lining
          </Button>
        </div>
      </Form>
    </Dialog>
  );
}

export function StartLiningForm({ defaultDay, suggestedName }: { defaultDay: string; suggestedName: string }) {
  const { pending, act } = useAct();
  const [f, setF] = useState({ name: suggestedName, material: "", day: defaultDay, mm: "", limit: "", source: "", planned: "150", before: "0" });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <Form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!(toNum(f.mm) > 0)) return void toast.error("Enter the thickness when new.");
        act(() => startLiningAction({ name: f.name, material: f.material, installedOn: f.day, installedMm: toNum(f.mm), limitMm: toNumOrNull(f.limit), limitSource: f.source, plannedHeats: toNum(f.planned), heatsBefore: toNumOrNull(f.before) ?? 0 }), "Lining started.");
      }}
    >
      <Field label="Name" htmlFor="sl-name">
        <Input id="sl-name" required value={f.name} onChange={(e) => set("name")(e.target.value)} />
      </Field>
      <Field label="Material" htmlFor="sl-mat">
        <Input id="sl-mat" value={f.material} onChange={(e) => set("material")(e.target.value)} />
      </Field>
      <Field label="First day in use" htmlFor="sl-day">
        <Input id="sl-day" type="date" required value={f.day} onChange={(e) => set("day")(e.target.value)} />
      </Field>
      <NumField id="sl-mm" label="Thickness when new (mm)" value={f.mm} min={0} onChange={set("mm")} />
      <NumField id="sl-limit" label="Minimum safe thickness (mm)" value={f.limit} min={0} onChange={set("limit")} hint="From your furnace or refractory maker. Leave empty if you do not have it." />
      <Field label="Who gave that minimum" htmlFor="sl-src">
        <Input id="sl-src" value={f.source} onChange={(e) => set("source")(e.target.value)} />
      </Field>
      <NumField id="sl-planned" label="Planned life (heats)" value={f.planned} min={1} step="1" onChange={set("planned")} hint="One study reports 140 to 190 heats for a 500 kg furnace. Your own history is better." />
      <NumField id="sl-before" label="Heats before this app's log" value={f.before} min={0} step="1" onChange={set("before")} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Start this lining
        </Button>
      </div>
    </Form>
  );
}

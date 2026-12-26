"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlaskConical, Loader2, PenLine, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addAdjustmentAction, createStudyAction, issueStudyAction, removeAdjustmentAction, simulateTrialAction } from "@/app/actions";
import { DRIVER_LABEL, DRIVERS, type Driver } from "@/domain/savings-model";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Field, Input, Textarea } from "@/components/ui/field";
import { NumField, toNum } from "@/components/ui/num-field";
import { useAct } from "@/components/ui/use-act";

export function StudyForm({ initial }: { initial: { baselineFrom: string; baselineTo: string; reportingFrom: string; reportingTo: string } }) {
  const router = useRouter();
  const { pending, act } = useAct();
  const [f, setF] = useState({ title: "", measure: "", ...initial, drivers: ["tonnes"] as Driver[] });
  const date = (k: "baselineFrom" | "baselineTo" | "reportingFrom" | "reportingTo", label: string) => (
    <Field label={label} htmlFor={`st-${k}`}>
      <Input id={`st-${k}`} type="date" required value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </Field>
  );
  return (
    <Form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => createStudyAction(f), "Study created.", (d) => {
          const id = (d as { id: string } | undefined)?.id;
          if (id) router.push(`/verification/proof?study=${id}`);
        });
      }}
    >
      <Field label="Title" htmlFor="st-title">
        <Input id="st-title" required value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} />
      </Field>
      <Field label="What changed in the plant" htmlFor="st-measure">
        <Textarea id="st-measure" required value={f.measure} maxLength={600} onChange={(e) => setF({ ...f, measure: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        {date("baselineFrom", "Before: from")}
        {date("baselineTo", "Before: to")}
        {date("reportingFrom", "After: from")}
        {date("reportingTo", "After: to")}
      </div>
      <fieldset>
        <legend className="mb-1 text-[13.5px] font-medium text-ink-2">Allow for differences in</legend>
        {DRIVERS.map((d) => (
          <label key={d} className="flex min-h-10 items-center gap-3 text-[15px]">
            <input type="checkbox" className="size-5" checked={f.drivers.includes(d)} onChange={(e) => setF({ ...f, drivers: e.target.checked ? [...f.drivers, d] : f.drivers.filter((x) => x !== d) })} />
            {DRIVER_LABEL[d]}
          </label>
        ))}
        {f.drivers.some((d) => d !== "tonnes") ? <p className="text-[14px] text-amber">If your change is meant to cut holding or cold starts, leave those off. Otherwise the saving is explained away.</p> : null}
      </fieldset>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Create study
        </Button>
        <p className="mt-2 text-[14px] text-ink-3">Dates and method cannot be edited afterwards. That is what makes the result fair.</p>
      </div>
    </Form>
  );
}

export function AdjustmentForm({ studyId, min, max }: { studyId: string; min: string; max: string }) {
  const { pending, act } = useAct();
  const [f, setF] = useState({ day: min, kwh: "", reason: "" });
  return (
    <Form
      className="grid items-end gap-3 sm:grid-cols-[160px_140px_minmax(0,1fr)_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        const kwh = toNum(f.kwh);
        if (Number.isNaN(kwh)) return void toast.error("Enter the energy in kWh.");
        act(() => addAdjustmentAction({ studyId, day: f.day, kwh, reason: f.reason }), "Adjustment added.", () => setF({ ...f, kwh: "", reason: "" }));
      }}
    >
      <Field label="Day" htmlFor="adj-day">
        <Input id="adj-day" type="date" required min={min} max={max} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
      </Field>
      <NumField id="adj-kwh" label="kWh" value={f.kwh} onChange={(kwh) => setF({ ...f, kwh })} />
      <Field label="What happened" htmlFor="adj-reason">
        <Input id="adj-reason" required value={f.reason} maxLength={400} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />} Add
      </Button>
    </Form>
  );
}

export function RemoveAdjustment({ id, label }: { id: string; label: string }) {
  const { pending, act } = useAct();
  return (
    <Button variant="ghost" size="icon" disabled={pending} aria-label={`Remove ${label}`} onClick={() => act(() => removeAdjustmentAction(id), "Adjustment removed.")}>
      <Trash2 />
    </Button>
  );
}

export function IssueStudyButton({ id }: { id: string }) {
  const { pending, act } = useAct();
  return (
    <Button disabled={pending} className="no-print" onClick={() => window.confirm("Sign this result? The figures are frozen and cannot be changed afterwards.") && act(() => issueStudyAction(id), "Result signed and frozen.")}>
      {pending ? <Loader2 className="animate-spin" /> : <PenLine />} Check and sign
    </Button>
  );
}

export function SimulateTrialButton() {
  const router = useRouter();
  const { pending, act } = useAct();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      data-testid="simulate-trial"
      onClick={() =>
        act(() => simulateTrialAction(), "Ten simulated days added.", (d) => {
          const r = d as { from: string; to: string } | undefined;
          if (r) router.push(`/verification/proof?from=${r.from}&to=${r.to}`);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <FlaskConical />} Add 10 simulated days
    </Button>
  );
}

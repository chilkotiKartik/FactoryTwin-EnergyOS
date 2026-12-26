"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { applyGridFactorAction, saveCarbonSettingsAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Field, Input } from "@/components/ui/field";
import { NumField, toNumOrNull } from "@/components/ui/num-field";
import { useAct } from "@/components/ui/use-act";

export function YieldForm({ goodYieldPct, yieldSource, revision }: { goodYieldPct: number | null; yieldSource: string; revision: number }) {
  const { pending, act } = useAct();
  const [f, setF] = useState({ y: goodYieldPct?.toString() ?? "", source: yieldSource });
  return (
    <Form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => saveCarbonSettingsAction({ goodYieldPct: toNumOrNull(f.y), yieldSource: f.source }, revision), "Yield saved.");
      }}
    >
      <NumField id="cy" label="Good castings, % of metal poured" value={f.y} min={10} max={100} onChange={(y) => setF({ ...f, y })} hint="Runners, risers and rejects are the rest. Leave empty if you do not measure it." />
      <Field label="Where it comes from" htmlFor="cy-src">
        <Input id="cy-src" value={f.source} maxLength={200} onChange={(e) => setF({ ...f, source: e.target.value })} />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save yield
        </Button>
      </div>
    </Form>
  );
}

export function UseFactorButton({ fy }: { fy: string }) {
  const { pending, act } = useAct();
  return (
    <Button variant="secondary" size="sm" disabled={pending} onClick={() => act(() => applyGridFactorAction(fy), `The app now uses the ${fy} factor.`)}>
      {pending ? <Loader2 className="animate-spin" /> : null} Use in the app
    </Button>
  );
}

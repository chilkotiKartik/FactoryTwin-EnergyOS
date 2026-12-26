"use client";

import { useState } from "react";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { acceptHandoverAction, deleteDelayAction, recordDelayAction, signHandoverAction } from "@/app/actions";
import { DELAY_CODE_LIST, DELAY_CODES, DELAY_GROUPS, DELAY_PHASE_LIST, DELAY_PHASES, HANDOVER_ITEMS, type DelayPhase } from "@/domain/delays";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { NumField, toNum } from "@/components/ui/num-field";
import { useAct } from "@/components/ui/use-act";

function ReasonOptions() {
  return (
    <>
      <option value="">Choose a reason</option>
      {DELAY_GROUPS.map((g, i) => (
        <optgroup key={g} label={g}>
          {DELAY_CODE_LIST.filter((c) => DELAY_CODES[c].group === i).map((c) => (
            <option key={c} value={c}>
              {DELAY_CODES[c].label}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

/** One wait the log found. Give it a reason and it leaves the list. */
export function ExplainWait({ wait, title }: { wait: { heatId: string; phase: DelayPhase; startAt: number; minutes: number; suggested: string | null }; title: string }) {
  const { pending, act } = useAct();
  const [code, setCode] = useState(wait.suggested ?? "");
  return (
    <Form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!code) return void toast.error("Choose a reason first.");
        act(() => recordDelayAction({ heatId: wait.heatId, code, phase: wait.phase, startAt: wait.startAt, minutes: wait.minutes, note: "" }), "Reason saved.");
      }}
    >
      <Select aria-label={`Reason for ${title}`} value={code} onChange={(e) => setCode(e.target.value)} className="w-56">
        <ReasonOptions />
      </Select>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Check />} Save
      </Button>
    </Form>
  );
}

export function AddDelay({ defaultStart, heats }: { defaultStart: string; heats: { id: string; label: string }[] }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ start: defaultStart, minutes: "", code: "", phase: "BEFORE_CHARGE", heatId: "", note: "" });
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Record a delay"
      description="For a wait the heat log cannot see, such as a power cut."
      trigger={
        <Button variant="secondary">
          <Plus /> Record a delay
        </Button>
      }
    >
      <Form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const minutes = toNum(f.minutes);
          if (!Number.isInteger(minutes)) return void toast.error("Enter whole minutes.");
          act(() => recordDelayAction({ heatId: f.heatId || null, code: f.code, phase: f.phase, startAt: f.start, minutes, note: f.note }), "Delay recorded.", () => {
            setOpen(false);
            setF({ ...f, minutes: "", code: "", note: "" });
          });
        }}
      >
        <Field label="Began" htmlFor="ad-start">
          <Input id="ad-start" type="datetime-local" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        </Field>
        <NumField id="ad-min" label="Minutes" value={f.minutes} min={1} step="1" onChange={(minutes) => setF({ ...f, minutes })} />
        <Field label="Reason" htmlFor="ad-code">
          <Select id="ad-code" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })}>
            <ReasonOptions />
          </Select>
        </Field>
        <Field label="The furnace was" htmlFor="ad-phase">
          <Select id="ad-phase" value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })}>
            {DELAY_PHASE_LIST.map((p) => (
              <option key={p} value={p}>
                {DELAY_PHASES[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Heat" htmlFor="ad-heat">
          <Select id="ad-heat" value={f.heatId} onChange={(e) => setF({ ...f, heatId: e.target.value })}>
            <option value="">Not tied to a heat</option>
            {heats.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note" htmlFor="ad-note">
          <Input id="ad-note" value={f.note} maxLength={300} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />} Save delay
          </Button>
        </div>
      </Form>
    </Dialog>
  );
}

export function RemoveDelay({ id, label }: { id: string; label: string }) {
  const { pending, act } = useAct();
  return (
    <Button variant="ghost" size="icon" disabled={pending} aria-label={`Remove ${label}`} onClick={() => act(() => deleteDelayAction(id), "Delay removed.")}>
      <Trash2 />
    </Button>
  );
}

type Answer = { state: "OK" | "ATTENTION" | ""; note: string };

export function HandoverForm({ day, shift, notes }: { day: string; shift: string; notes: Partial<Record<string, string>> }) {
  const { pending, act } = useAct();
  const [items, setItems] = useState<Record<string, Answer>>(() => Object.fromEntries(HANDOVER_ITEMS.map((i) => [i.id, { state: "", note: "" }])));
  const [message, setMessage] = useState("");
  const left = HANDOVER_ITEMS.filter((i) => !items[i.id].state || (items[i.id].state === "ATTENTION" && items[i.id].note.trim().length < 3));
  const set = (id: string, p: Partial<Answer>) => setItems({ ...items, [id]: { ...items[id], ...p } });
  return (
    <Form
      className="flex flex-col"
      data-testid="handover-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (left.length) return void toast.error(`Still to answer: ${left.map((i) => i.label).join(", ")}.`);
        act(() => signHandoverAction({ day, shift, items, message }), "Handover signed. The next shift can now accept it.");
      }}
    >
      {HANDOVER_ITEMS.map((i) => (
        <fieldset key={i.id} className="border-b border-line py-4">
          <legend className="float-left text-[16px] font-semibold">{i.label}</legend>
          <div className="clear-both grid gap-x-6 gap-y-2 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <p className="text-[14px] text-ink-3">{i.hint}</p>
              {notes[i.id] ? <p className="text-[14px] font-medium text-amber">{notes[i.id]}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {(["OK", "ATTENTION"] as const).map((s) => (
                <label key={s} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-3 text-[15px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${items[i.id].state === s ? "border-ink bg-ink text-surface-solid" : "border-line-strong bg-surface-2 text-ink-2"}`}>
                  <input type="radio" name={`h-${i.id}`} className="sr-only" checked={items[i.id].state === s} onChange={() => set(i.id, { state: s })} />
                  {s === "OK" ? "Normal" : "Needs attention"}
                </label>
              ))}
            </div>
          </div>
          <Input aria-label={`${i.label} note`} placeholder={items[i.id].state === "ATTENTION" ? "What is wrong, and what should they do?" : "Note, if any"} value={items[i.id].note} maxLength={400} onChange={(e) => set(i.id, { note: e.target.value })} className="mt-3" />
        </fieldset>
      ))}
      <Field label="Anything else for the next shift" htmlFor="h-msg" className="mt-4">
        <Textarea id="h-msg" value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Check />} Sign and hand over
        </Button>
        <p className="text-[14.5px] text-ink-3" aria-live="polite">
          {left.length ? `${left.length} of ${HANDOVER_ITEMS.length} still to answer` : "All answered"}
        </p>
      </div>
    </Form>
  );
}

export function AcceptHandover({ id, mine }: { id: string; mine: boolean }) {
  const { pending, act } = useAct();
  const [q, setQ] = useState("");
  if (mine) return <p className="text-[14.5px] text-ink-3">Waiting for the next shift. The person taking over has to accept it.</p>;
  return (
    <Form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => acceptHandoverAction(id, q), "Handover accepted. The record is closed.");
      }}
    >
      <Field label="Questions you asked, or your own note" htmlFor={`aq-${id}`} hint="Walk through the points together at the furnace, then accept.">
        <Input id={`aq-${id}`} value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Check />} I accept this shift
        </Button>
      </div>
    </Form>
  );
}

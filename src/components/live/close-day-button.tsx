"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Closes a day that was run live and forgotten. Today's day is closed on the supervisor screen. */
export function CloseDayButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function close() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await fetch("/api/live/close", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) });
      if (r.ok) router.refresh();
      else setProblem(((await r.json()) as { error?: { message?: string } }).error?.message ?? "The day could not be closed.");
    } catch {
      setProblem("No connection. The day is not closed yet.");
    }
    setBusy(false);
  }
  return (
    <>
      <Button onClick={() => void close()} disabled={busy}>
        {busy ? "Closing…" : "Close this day"}
      </Button>
      {problem ? (
        <p role="alert" className="mt-2 text-[15px] text-red">
          {problem}
        </p>
      ) : null}
    </>
  );
}

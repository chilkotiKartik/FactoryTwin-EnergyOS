"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Cpu, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { runOptimizationAction } from "@/app/actions";
import { Button } from "@/components/ui/button";

/** Runs the optimiser on the server. The progress strip shows that a request is in flight; it does not invent steps or timings. */
export function RunOptimizerButton({ planId, disabled }: { planId: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [last, setLast] = useState<{ message: string; recId: string | null; status: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        variant="primary"
        size="lg"
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            const r = await runOptimizationAction(planId);
            if (!r.ok || !r.data) return void toast.error(r.message ?? "The optimiser could not run.");
            setLast({ message: r.data.message, recId: r.data.recommendationId, status: r.data.status });
            if (r.data.status === "OPTIMAL") toast.success(r.data.message);
            else toast.warning(r.data.message);
            router.refresh();
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <Cpu />}
        {pending ? "Solving…" : "Run optimiser"}
      </Button>
      {last?.recId ? (
        <Link href={`/recommendations/${last.recId}`} className="text-[14.5px] underline underline-offset-4">
          Review recommendation
        </Link>
      ) : null}
    </div>
  );
}

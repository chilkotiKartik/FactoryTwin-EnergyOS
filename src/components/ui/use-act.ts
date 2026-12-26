"use client";

import { unstable_isUnrecognizedActionError as isOldPage, unstable_rethrow, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

/** Run a server action, say what happened, and refresh the page's figures. */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = <T,>(fn: () => Promise<{ ok: boolean; message?: string; data?: T }>, done: string, after?: (data: T | undefined) => void) =>
    start(async () => {
      let r;
      try {
        r = await fn();
      } catch (e) {
        unstable_rethrow(e);
        // The app was updated while this page was open, or the line dropped. What was typed stays on the page.
        if (isOldPage(e)) return void toast.error("The app was updated while this page was open. Copy anything you typed, then reload.", { duration: Infinity, action: { label: "Reload", onClick: () => window.location.reload() } });
        return void toast.error("No answer from the server. Nothing was confirmed as saved. Check, then try again.");
      }
      if (!r.ok) return void toast.error(r.message ?? "That did not work. Try again.");
      toast.success(done);
      after?.(r.data);
      router.refresh();
    });
  return { pending, act };
}

"use client";

import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState

      title="This page could not be loaded"
      action={
        <span className="flex flex-wrap gap-2">
          <Button onClick={() => window.location.reload()}>Reload the page</Button>
          <Button variant="secondary" onClick={reset}>
            Try again
          </Button>
        </span>
      }
    >
      The app may have been updated while this page was open. Reloading usually fixes it.
      {error.digest ? ` If it keeps happening, give your administrator this reference: ${error.digest}.` : ""}
    </EmptyState>
  );
}

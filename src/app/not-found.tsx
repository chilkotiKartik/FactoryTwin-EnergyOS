import Link from "next/link";
import { EmptyState } from "@/components/ui/empty";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <EmptyState
        title="Not found"
        action={
          <Link
            href="/dashboard"
            className="text-[14.5px] font-medium text-ink underline"
          >
            Back to the dashboard
          </Link>
        }
      >
        The page or record does not exist, or it belongs to a factory you are
        not signed in to.
      </EmptyState>
    </main>
  );
}

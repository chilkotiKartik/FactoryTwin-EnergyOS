import Link from "next/link";
import { cn } from "@/lib/cn";

/** The product name, set in type. */
export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("whitespace-nowrap rounded-control text-[18px] font-semibold text-ink", className)}>
      FactoryTwin EnergyOS
    </Link>
  );
}

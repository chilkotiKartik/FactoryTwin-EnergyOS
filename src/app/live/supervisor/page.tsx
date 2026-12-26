import type { Metadata } from "next";
import { LivePage } from "@/components/live/live-page";

export const metadata: Metadata = { title: "Live shift: supervisor" };

export default function SupervisorPage() {
  return <LivePage screen="SUPERVISOR" />;
}

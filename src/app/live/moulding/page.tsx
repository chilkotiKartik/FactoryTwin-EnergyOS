import type { Metadata } from "next";
import { LivePage } from "@/components/live/live-page";

export const metadata: Metadata = { title: "Live shift: moulding" };

export default function MouldingPage() {
  return <LivePage screen="MOULDING" />;
}

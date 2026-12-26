import type { Metadata } from "next";
import { LivePage } from "@/components/live/live-page";

export const metadata: Metadata = { title: "Live shift: furnace" };

export default function FurnacePage() {
  return <LivePage screen="FURNACE" />;
}

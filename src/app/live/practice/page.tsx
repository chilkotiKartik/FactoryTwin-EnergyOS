import type { Metadata } from "next";
import { PracticeShift } from "@/components/live/practice";
import { liveActor } from "@/components/live/live-page";

export const metadata: Metadata = { title: "Practice shift" };

export default async function PracticePage() {
  await liveActor("/live/practice");
  return <PracticeShift />;
}

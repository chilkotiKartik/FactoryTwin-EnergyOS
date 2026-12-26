import type { Metadata, Viewport } from "next";
import { Anek_Devanagari } from "next/font/google";
import { KeepOpen } from "@/components/live/keep-open";
import "@/components/live/live.css";

// Only the draft Marathi and Hindi in the practice shift need it, so it is not loaded ahead.
const deva = Anek_Devanagari({ subsets: ["devanagari"], axes: ["wdth"], variable: "--font-anek-deva", display: "swap", preload: false });

export const metadata: Metadata = { title: "Live shift" };
export const viewport: Viewport = { themeColor: "#161d20", colorScheme: "light", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function LiveLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={`live ${deva.variable}`}>
      {children}
      <KeepOpen />
    </main>
  );
}

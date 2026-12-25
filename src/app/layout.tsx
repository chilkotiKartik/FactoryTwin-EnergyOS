import type { Metadata, Viewport } from "next";
import { Anek_Latin, Londrina_Solid } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Anek is drawn by an Indian foundry, has a proper ₹, and its figures line up in tables.
const anek = Anek_Latin({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-anek", display: "swap" });

// Londrina is based on hand-painted street signs. It is only used for poster lettering.
const londrina = Londrina_Solid({ subsets: ["latin"], weight: "900", variable: "--font-londrina", display: "swap" });

export const metadata: Metadata = {
  title: { default: "FactoryTwin EnergyOS", template: "%s · FactoryTwin EnergyOS" },
  description: "Production-aware energy optimisation for induction-furnace foundries: heat-level energy, explainable anomalies, feasible schedules, human approval and savings verification.",
};

export const viewport: Viewport = { themeColor: "#e6eae9", colorScheme: "light", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${anek.variable} ${londrina.variable}`}>
      <body className="min-h-dvh">
        {children}
        <Toaster position="bottom-right" theme="light" richColors closeButton toastOptions={{ style: { fontFamily: "var(--font-anek)", fontSize: "15px" } }} />
      </body>
    </html>
  );
}

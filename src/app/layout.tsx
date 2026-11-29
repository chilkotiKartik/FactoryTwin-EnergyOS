import type { Metadata, Viewport } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { Spotlight } from "@/components/fx/spotlight";
import "./globals.css";

// Typography from the ui-ux-pro-max pairing for data dashboards: Fira Sans for
// UI text, Fira Code for figures and identifiers.
const sans = Fira_Sans({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-fira-sans", display: "swap" });
const mono = Fira_Code({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-fira-code", display: "swap" });

export const metadata: Metadata = {
  title: { default: "FactoryTwin EnergyOS", template: "%s · FactoryTwin EnergyOS" },
  description: "Production-aware energy optimisation for induction-furnace foundries: heat-level energy, explainable anomalies, feasible schedules, human approval and savings verification.",
};

export const viewport: Viewport = { themeColor: "#060a13", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh">
        {children}
        <Spotlight />
        <Toaster position="bottom-right" theme="dark" richColors closeButton toastOptions={{ style: { fontFamily: "var(--font-fira-sans)" } }} />
      </body>
    </html>
  );
}

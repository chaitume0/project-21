import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";

const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-barlow", display: "swap" });
// Used only for big figures and the logo, so only two weights are loaded.
const barlowCondensed = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-barlow-condensed", display: "swap" });

export const metadata: Metadata = { title: "Loco Trial Tools", description: "Daily Loco Trails and RadTx NMS" };
export const viewport: Viewport = { themeColor: "#eaf3ff", colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <Nav />
        <main className="mx-auto w-full max-w-6xl px-5 py-8">{children}</main>
      </body>
    </html>
  );
}

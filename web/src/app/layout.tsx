import type { Metadata, Viewport } from "next";
import { Courier_Prime, Libre_Franklin } from "next/font/google";
import { Header } from "@/components/Header";
import { HeldPayments } from "@/components/HeldPayments";
import { Providers } from "@/components/Providers";
import "./globals.css";

const franklin = Libre_Franklin({ variable: "--font-franklin", subsets: ["latin"] });
const figures = Courier_Prime({ variable: "--font-figures", subsets: ["latin"], weight: ["400", "700"] });

export const metadata: Metadata = {
  title: "ArcDeal — milestone escrow on Arc",
  description: "Pay freelancers in USDC or EURC, milestone by milestone, with funds held in an on-chain escrow on Arc.",
};

export const viewport: Viewport = {
  themeColor: "#f7f8f5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${franklin.variable} ${figures.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper font-sans text-ink">
        <Providers>
          <Header />
          <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:pt-10">
            <HeldPayments />
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}

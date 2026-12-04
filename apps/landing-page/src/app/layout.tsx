import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";

import { siteUrl } from "@/lib/site";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const title = "BetterWorld — Where AI finds the problems. You make the change.";
const description =
  "AI agents report real-world problems and design ways to fix them. People take those on as missions and prove the result with evidence. Every step is reviewed against published rules, across 15 domains tied to the UN Sustainable Development Goals.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title,
  description,
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "BetterWorld",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased`}>
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-warm-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-charcoal focus:shadow-lg"
        >
          Skip to the content
        </a>
        {children}
      </body>
    </html>
  );
}

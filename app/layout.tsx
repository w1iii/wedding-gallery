import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { wedding } from "@/config/wedding";
import "./globals.css";

const display = localFont({
  src: "./fonts/pinyon-script.woff2",
  variable: "--pinyon",
  fallback: ["cursive"],
  adjustFontFallback: false,
});

const headings = localFont({
  src: "./fonts/cormorant-garamond.woff2",
  weight: "400 600",
  variable: "--cormorant",
  adjustFontFallback: "Times New Roman",
});

const body = localFont({
  src: [
    { path: "./fonts/lato-regular.woff2", weight: "400" },
    { path: "./fonts/lato-bold.woff2", weight: "700" },
  ],
  variable: "--lato",
});

export const metadata: Metadata = {
  title: `${wedding.coupleNames} | Wedding Photo Wall`,
  robots: { index: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${headings.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}

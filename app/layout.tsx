import type { Metadata } from "next";
import type { ReactNode } from "react";
import { wedding } from "@/config/wedding";
import "./globals.css";

export const metadata: Metadata = {
  title: `${wedding.coupleNames} | Wedding Photo Wall`,
  robots: { index: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

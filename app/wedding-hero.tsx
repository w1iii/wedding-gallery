import type { ReactNode } from "react";
import { wedding } from "@/config/wedding";
import { HandwrittenNames, TypedCopy } from "./home-intro";
import { WeddingBackdrop } from "./wedding-design";

export function WeddingHero({ children, table, animateBackdrop }: { children: ReactNode; table?: number; animateBackdrop?: boolean }) {
  const isTable = table !== undefined;

  return (
    <main className={`relative isolate flex min-h-dvh flex-col items-center gap-8 px-6 py-10 text-center text-ivory ${isTable ? "" : "justify-center"}`}>
      {isTable ? (
        <div className="pointer-events-none fixed inset-0 -z-10">
          <WeddingBackdrop view="hero" />
        </div>
      ) : (
        <WeddingBackdrop view="hero" animated={animateBackdrop} />
      )}
      <header className="flex w-full flex-col items-center gap-2">
        <p className="wedding-label"><TypedCopy start={80}>Wedding photo wall</TypedCopy></p>
        <HandwrittenNames names={wedding.coupleNames} />
        <time className="wedding-label text-lg" dateTime={wedding.date}><TypedCopy start={400}>{wedding.dateLabel}</TypedCopy></time>
        {isTable && <p className="wedding-label mt-2">Table {table}</p>}
      </header>
      {children}
    </main>
  );
}

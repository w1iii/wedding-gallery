import type { ReactNode } from "react";
import { wedding } from "@/config/wedding";

export function WeddingBackdrop({ view = "banner", animated = false }: { view?: "banner" | "hero" | "live"; animated?: boolean }) {
  return (
    <div aria-hidden="true" className="wedding-backdrop" data-view={view}>
      <picture>
        {animated && (
          <source media="(prefers-reduced-motion: no-preference)" srcSet={wedding.coverMotionImage} type="image/webp" />
        )}
        <img alt="" className="h-full w-full object-cover" fetchPriority={view === "hero" ? "high" : undefined} src={wedding.coverImage} />
      </picture>
    </div>
  );
}

export function WeddingBanner({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return (
    <header className="relative isolate border-b border-line text-ivory">
      <WeddingBackdrop />
      <div className={`mx-auto w-full px-6 md:px-8 ${compact ? "max-w-2xl py-4 md:py-5" : "max-w-5xl py-8 md:py-12"}`}>
        {children}
      </div>
    </header>
  );
}

export function BackArrow() {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
      <path d="m11 5-7 7 7 7M4 12h16" />
    </svg>
  );
}

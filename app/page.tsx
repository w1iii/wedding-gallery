import { wedding } from "@/config/wedding";
import { WeddingBackdrop } from "./wedding-design";

export default function Home() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-10 text-center text-ivory">
      <WeddingBackdrop view="hero" />
      <header className="flex w-full flex-col items-center gap-2">
        <p className="wedding-label">Wedding photo wall</p>
        <h1 className="font-display text-[clamp(2rem,7vw,4.75rem)] leading-tight text-balance">{wedding.coupleNames}</h1>
        <time className="wedding-label text-lg" dateTime={wedding.date}>{wedding.dateLabel}</time>
      </header>
      <div className="flex w-full max-w-md flex-col items-center gap-4">
        <p className="text-[0.9375rem] leading-6 text-pretty">{wedding.welcome}</p>
        <a className="button-primary mt-2 w-full border-white/35 tracking-wide shadow-md focus-visible:outline-ivory" href="/gallery">
          <svg aria-hidden="true" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
            <rect height="13" rx="2" width="15" x="6" y="4" />
            <path d="M3 8v10a2 2 0 0 0 2 2h12m-9-6 3-3 2.5 2.5 2.5-3L20 15" />
            <circle cx="10" cy="8" r=".75" />
          </svg>
          View the gallery
        </a>
        <a className="inline-flex min-h-12 items-center rounded-lg px-4 text-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ivory" href="/live">
          Live photo wall
        </a>
      </div>
    </main>
  );
}

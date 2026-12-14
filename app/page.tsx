import { wedding } from "@/config/wedding";
import { HandwrittenNames, TypedCopy } from "./home-intro";
import styles from "./home-intro.module.css";
import { WeddingBackdrop } from "./wedding-design";

export default function Home() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-10 text-center text-ivory">
      <WeddingBackdrop view="hero" />
      <header className="flex w-full flex-col items-center gap-2">
        <p className="wedding-label"><TypedCopy start={80}>Wedding photo wall</TypedCopy></p>
        <HandwrittenNames names={wedding.coupleNames} />
        <time className="wedding-label text-lg" dateTime={wedding.date}><TypedCopy start={400}>{wedding.dateLabel}</TypedCopy></time>
      </header>
      <div className={`${styles.actions} flex w-full max-w-md flex-col items-center gap-4`}>
        <p className="text-[0.9375rem] leading-6 text-pretty"><TypedCopy start={620}>{wedding.welcome}</TypedCopy></p>
        <a className={`${styles.action} button-primary mt-2 w-full border-white/35 tracking-wide shadow-md focus-visible:outline-ivory`} href="/gallery">
          <svg aria-hidden="true" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
            <rect height="13" rx="2" width="15" x="6" y="4" />
            <path d="M3 8v10a2 2 0 0 0 2 2h12m-9-6 3-3 2.5 2.5 2.5-3L20 15" />
            <circle cx="10" cy="8" r=".75" />
          </svg>
          View the gallery
        </a>
        <a className={`${styles.action} inline-flex min-h-12 items-center rounded-lg px-4 text-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ivory`} href="/live">
          Live photo wall
        </a>
      </div>
    </main>
  );
}

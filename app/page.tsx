import Image from "next/image";
import { wedding } from "@/config/wedding";

export default function Home() {
  return (
    <main className="mx-auto max-w-lg px-6 py-12 sm:py-20">
      <p className="text-sm font-medium text-[var(--accent)]">Wedding photo wall</p>
      <h1 className="mt-2 font-serif text-5xl leading-tight">{wedding.coupleNames}</h1>
      <time className="mt-2 block text-stone-600" dateTime={wedding.date}>
        {wedding.dateLabel}
      </time>
      <Image
        alt=""
        className="mt-8 aspect-[5/3] w-full rounded-xl object-cover"
        height={720}
        src={wedding.coverImage}
        width={1200}
      />
      <p className="mt-6 leading-relaxed text-stone-700">{wedding.welcome}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a
          className="inline-flex min-h-12 items-center rounded-lg bg-[var(--accent)] px-4 font-medium text-white"
          href="/gallery"
        >
          View the gallery
        </a>
        <a className="inline-flex min-h-12 items-center px-2 font-medium text-[var(--accent)] underline underline-offset-4" href="/live">
          Live Polaroid wall
        </a>
      </div>
    </main>
  );
}

import { wedding } from "@/config/wedding";
import { readTableWall } from "@/lib/server/table-wall";
import { parseTableNumber, SHOT_LIMIT, videoPreviewSrc } from "@/lib/wall";
import { ShotComposer } from "./shot-composer";

export default async function TablePage({ params, searchParams }: PageProps<"/t/[table]">) {
  const [{ table: rawTable }, { k }] = await Promise.all([params, searchParams]);
  const table = parseTableNumber(rawTable);
  const wall = table !== null && typeof k === "string" ? await readTableWall(table, k) : null;

  if (table === null || !wall) {
    return (
      <main className="mx-auto max-w-lg px-6 py-12 sm:py-20">
        <p className="font-medium text-[var(--accent)]">{wedding.coupleNames}</p>
        <h1 className="mt-3 font-serif text-3xl">Please scan the QR code on your table.</h1>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-10 sm:py-16">
      <header>
        <p className="font-medium text-[var(--accent)]">{wedding.coupleNames}</p>
        <time className="text-sm text-stone-600" dateTime={wedding.date}>{wedding.dateLabel}</time>
        <h1 className="mt-4 font-serif text-5xl leading-tight">Table {table}</h1>
        <p className="mt-2 font-medium">{wall.shotsLeft} of {SHOT_LIMIT} shots left</p>
      </header>

      <div className="mt-7">
        <p className="mb-4 text-sm text-stone-600">Other guests can see what you send.</p>
        {wall.shotsLeft > 0 ? (
          <ShotComposer key={table} table={table} />
        ) : (
          <a
            className="inline-flex min-h-12 items-center rounded-lg bg-[var(--accent)] px-4 font-medium text-white"
            href="/gallery"
          >
            See the other tables
          </a>
        )}
      </div>

      <section aria-labelledby="table-shots" className="mt-10 border-t border-stone-200 pt-6">
        <h2 id="table-shots" className="font-serif text-2xl">This table’s shots</h2>
        {wall.shots.length === 0 ? (
          <p className="mt-2 text-stone-600">No shots to show yet.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-4">
            {wall.shots.map((shot) => (
              <li key={shot.id} className="min-w-0">
                {shot.mediaType === "photo" ? (
                  <img alt={`Photo from Table ${table}`} className="aspect-square w-full rounded-lg object-cover" loading="lazy" src={shot.url} />
                ) : (
                  <video
                    aria-label={`Video from Table ${table}`}
                    className="aspect-square w-full rounded-lg bg-stone-100 object-contain"
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    src={videoPreviewSrc(shot.url)}
                  />
                )}
                {shot.name && <p className="mt-2 text-sm font-medium break-words">{shot.name}</p>}
                {shot.message && <p className="mt-1 text-sm text-stone-600 break-words">{shot.message}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {wall.shotsLeft > 0 && (
        <a className="mt-4 inline-flex min-h-12 items-center font-medium text-[var(--accent)] underline underline-offset-4" href="/gallery">
          See the other tables
        </a>
      )}
    </main>
  );
}

import { wedding } from "@/config/wedding";
import { readTableWall } from "@/lib/server/table-wall";
import { parseTableNumber, SHOT_LIMIT, videoPreviewSrc } from "@/lib/wall";
import { WeddingBanner } from "../../wedding-design";
import { ShotComposer } from "./shot-composer";

export default async function TablePage({ params, searchParams }: PageProps<"/t/[table]">) {
  const [{ table: rawTable }, { k }] = await Promise.all([params, searchParams]);
  const table = parseTableNumber(rawTable);
  const wall = table !== null && typeof k === "string" ? await readTableWall(table, k) : null;

  if (table === null || !wall) {
    return (
      <main>
        <WeddingBanner compact>
          <p className="font-display text-3xl">{wedding.coupleNames}</p>
          <p className="wedding-label">Wedding photo wall</p>
        </WeddingBanner>
        <div className="mx-auto max-w-2xl px-6 py-8 md:px-8">
          <h1 className="rounded-xl border border-line bg-ivory p-6 font-serif text-3xl leading-tight text-balance">
            Please scan the QR code on your table.
          </h1>
        </div>
      </main>
    );
  }

  return (
    <main>
      <WeddingBanner compact>
        <p className="font-display text-3xl">{wedding.coupleNames}</p>
        <time className="wedding-label" dateTime={wedding.date}>{wedding.dateLabel}</time>
        <h1 className="mt-3 font-serif text-4xl leading-tight">Table {table}</h1>
      </WeddingBanner>

      <div className="mx-auto max-w-2xl px-6 py-7 md:px-8">
        <section aria-labelledby="share-heading" className="wedding-enter wedding-enter-rise rounded-2xl border border-line bg-ivory p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="share-heading" className="font-serif text-3xl leading-tight">
              {wall.shotsLeft > 0 ? "Share a shot" : "Your table’s shots are all used"}
            </h2>
            <p className="rounded-full border border-line bg-white px-3 py-1 text-sm font-bold text-navy tabular-nums">
              {wall.shotsLeft} of {SHOT_LIMIT} shots left
            </p>
          </div>
          <p className="mt-2 text-sm text-muted">Other guests can see what you send.</p>
          <div className="mt-4">
            {wall.shotsLeft > 0 ? (
              <ShotComposer key={table} table={table} />
            ) : (
              <a className="button-primary w-full sm:w-auto" href="/gallery">See the other tables</a>
            )}
          </div>
        </section>

        <section aria-labelledby="table-shots" className="mt-8 border-t border-line pt-6">
          <h2 id="table-shots" className="font-serif text-3xl leading-tight">This table’s shots</h2>
          {wall.shots.length === 0 ? (
            <p className="mt-3 rounded-xl border border-line bg-ivory p-4 text-sm text-muted">No shots to show yet.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-4">
              {wall.shots.map((shot) => (
                <li key={shot.id} className="min-w-0 rounded-xl border border-line bg-ivory p-1">
                  {shot.mediaType === "photo" ? (
                    <img alt={`Photo from Table ${table}`} className="aspect-square w-full rounded-lg object-cover" loading="lazy" src={shot.url} />
                  ) : (
                    <video
                      aria-label={`Video from Table ${table}`}
                      className="aspect-square w-full rounded-lg bg-paper object-contain"
                      controls
                      muted
                      playsInline
                      preload="metadata"
                      src={videoPreviewSrc(shot.url)}
                    />
                  )}
                  {(shot.name || shot.message) && (
                    <div className="px-2 py-2 wrap-break-word">
                      {shot.name && <p className="font-serif text-lg leading-tight font-semibold">{shot.name}</p>}
                      {shot.message && <p className="mt-1 text-sm text-muted">{shot.message}</p>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        {wall.shotsLeft > 0 && (
          <a className="button-secondary mt-4" href="/gallery">See the other tables</a>
        )}
      </div>
    </main>
  );
}

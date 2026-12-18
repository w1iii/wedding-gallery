import type { ReactNode } from "react";
import { wedding } from "@/config/wedding";
import { readTableWall } from "@/lib/server/table-wall";
import { parseTableNumber, SHOT_LIMIT, videoPreviewSrc } from "@/lib/wall";
import { FallingFlowers } from "../../falling-flowers";
import { TypedCopy } from "../../home-intro";
import { WeddingHero } from "../../wedding-hero";
import { ShotComposer } from "./shot-composer";

function TablePhotoNavigation({ insideSharePanel = false }: { insideSharePanel?: boolean }) {
  return (
    <nav aria-label="Browse wedding photos" className="grid grid-cols-2 gap-2 self-center">
      <a className={insideSharePanel ? "button-primary" : "button-secondary"} href="/gallery">See the other tables</a>
      <a
        className={`button-secondary bg-transparent hover:bg-transparent hover:underline ${insideSharePanel ? "" : "border-ivory text-ivory focus-visible:outline-ivory"}`}
        href="/live"
      >
        Live photo wall
      </a>
    </nav>
  );
}

export async function TableWall({ rawTable, tableKey, animateLanding, navigation }: {
  animateLanding?: boolean;
  navigation?: ReactNode;
  rawTable: string | string[] | undefined;
  tableKey: string | string[] | undefined;
}) {
  const table = typeof rawTable === "string" ? parseTableNumber(rawTable) : null;
  const wall = table !== null && typeof tableKey === "string" ? await readTableWall(table, tableKey) : null;
  const welcome = (
    <p className="text-[0.9375rem] leading-6 text-pretty"><TypedCopy start={650}>{wedding.welcome}</TypedCopy></p>
  );

  if (table === null || !wall) {
    return (
      <WeddingHero animateBackdrop={animateLanding}>
        {welcome}
        <p className="wedding-qr-intro w-full max-w-md rounded-2xl border border-line bg-ivory p-4 font-serif text-2xl leading-tight text-balance text-ink sm:p-6">
          Please scan the QR code on your table.
        </p>
        {navigation}
        {animateLanding && <FallingFlowers />}
      </WeddingHero>
    );
  }

  return (
    <WeddingHero table={table}>
      {welcome}
      <div className="flex w-full max-w-md flex-col gap-4 text-left text-ink">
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
              <TablePhotoNavigation insideSharePanel />
            )}
          </div>
        </section>

        <section aria-labelledby="table-shots" className="rounded-2xl border border-line bg-ivory p-4 sm:p-6">
          <h2 id="table-shots" className="font-serif text-3xl leading-tight">This table’s shots</h2>
          {wall.shots.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No shots to show yet.</p>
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
        {wall.shotsLeft > 0 && <TablePhotoNavigation />}
      </div>
      {navigation}
    </WeddingHero>
  );
}

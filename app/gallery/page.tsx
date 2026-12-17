import Link from "next/link";
import { connection } from "next/server";
import { wedding } from "@/config/wedding";
import { readGallery } from "@/lib/server/gallery";
import { BackArrow, WeddingBanner } from "../wedding-design";

export default async function GalleryPage() {
  await connection();
  const tables = await readGallery();

  return (
    <main>
      <WeddingBanner>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <a className="inline-flex min-h-12 items-center gap-2 rounded font-display text-3xl hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory md:text-5xl" href="/">
            <BackArrow />
            {wedding.coupleNames}
          </a>
          <Link className="button-secondary ml-auto focus-visible:outline-ivory" href="/live">View live photo wall</Link>
        </div>
        <h1 className="mt-3 font-serif text-4xl leading-tight font-medium">Wedding gallery</h1>
        <p className="mt-1 text-[0.9375rem] leading-6">Pick a table to see its shots.</p>
      </WeddingBanner>

      <div className="mx-auto w-full max-w-5xl px-6 py-8 md:px-8 md:py-12">
        {tables.length === 0 ? (
          <p className="wedding-enter rounded-xl border border-line bg-ivory p-5 text-muted">No tables yet.</p>
        ) : (
          <ul className="wedding-enter wedding-enter-rise grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 md:gap-8">
            {tables.map(({ table, count, coverUrl }) => {
              const caption = (
                <>
                  <h2 className="mt-2 font-serif text-lg leading-6 font-semibold tracking-wide">Table {table}</h2>
                  <p className="text-sm text-muted tabular-nums">{count} {count === 1 ? "shot" : "shots"}</p>
                </>
              );

              return (
                <li key={table}>
                  {count === 0 ? (
                    <>
                      <div className="grid aspect-[4/3] place-items-center rounded-xl border border-line bg-paper p-2 text-center text-sm text-muted">
                        No shots yet
                      </div>
                      {caption}
                    </>
                  ) : (
                    <a
                      className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
                      href={`/gallery/${table}`}
                    >
                      <div className="relative isolate aspect-[4/3]">
                        {count > 1 && (
                          <div aria-hidden="true" className={`absolute inset-0 translate-x-0.5 rounded-xl border border-line bg-paper ${table % 2 === 0 ? "-rotate-2" : "rotate-2"}`} />
                        )}
                        <div className="relative h-full rounded-xl border border-line bg-white p-1 shadow-sm">
                          {coverUrl ? (
                            <img alt="" className="h-full w-full rounded-lg object-cover" loading="lazy" src={coverUrl} />
                          ) : (
                            <span className="grid h-full place-items-center rounded-lg bg-ivory p-2 text-center text-sm text-muted">Video shots</span>
                          )}
                        </div>
                      </div>
                      {caption}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

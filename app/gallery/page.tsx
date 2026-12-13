import { connection } from "next/server";
import { wedding } from "@/config/wedding";
import { readGallery } from "@/lib/server/gallery";

export default async function GalleryPage() {
  await connection();
  const tables = await readGallery();

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 sm:py-16">
      <a className="inline-flex min-h-12 items-center font-medium text-[var(--accent)] underline underline-offset-4" href="/">
        {wedding.coupleNames}
      </a>
      <h1 className="mt-2 font-serif text-5xl leading-tight">Wedding gallery</h1>
      <p className="mt-2 text-stone-600">Pick a table to see its shots.</p>

      {tables.length === 0 ? (
        <p className="mt-8 text-stone-600">No tables yet.</p>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3">
          {tables.map(({ table, count, coverUrl }) => (
            <li key={table}>
              <a
                className="block rounded-xl px-1 pb-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]"
                href={`/gallery/${table}`}
              >
                <div aria-hidden="true" className="relative aspect-[4/3]">
                  {count > 2 && <div className="absolute inset-1 translate-x-1 rotate-6 rounded-xl border border-stone-300 bg-stone-100" />}
                  {count > 1 && <div className="absolute inset-0 translate-x-0.5 rotate-3 rounded-xl border border-stone-300 bg-stone-100" />}
                  <div className="relative grid h-full place-items-center overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                    {coverUrl ? (
                      <img alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" src={coverUrl} />
                    ) : (
                      <span className="px-2 text-center text-sm text-stone-500">{count > 0 ? "Video shots" : "No shots yet"}</span>
                    )}
                  </div>
                </div>
                <h2 className="mt-3 font-medium">Table {table}</h2>
                <p className="text-sm text-stone-600">{count} {count === 1 ? "shot" : "shots"}</p>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

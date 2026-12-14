import { notFound } from "next/navigation";
import { connection } from "next/server";
import { wedding } from "@/config/wedding";
import { readGalleryTable } from "@/lib/server/gallery";
import { parseTableNumber } from "@/lib/wall";
import { BackArrow, WeddingBackdrop } from "../../wedding-design";
import { ShotStack } from "./shot-stack";

export default async function GalleryTablePage({ params }: PageProps<"/gallery/[table]">) {
  await connection();
  const table = parseTableNumber((await params).table);
  if (table === null) notFound();
  const shots = await readGalleryTable(table);
  if (!shots) notFound();

  return (
    <main className="relative isolate flex min-h-dvh w-full flex-col overflow-x-clip text-ivory">
      <WeddingBackdrop view="live" />
      <header className="mx-auto flex w-full max-w-7xl flex-wrap items-start justify-between gap-x-4 gap-y-2 px-6 pt-4 sm:px-8">
        <div className="wedding-enter">
          <p className="font-display text-3xl leading-tight md:text-5xl">{wedding.coupleNames}</p>
          <h1 className="wedding-label mt-1">Table {table}</h1>
        </div>
        <a
          className="button-secondary min-h-11 shrink-0 bg-ivory px-3 shadow-md hover:bg-paper focus-visible:outline-ivory"
          href="/gallery"
        >
          <BackArrow />
          All tables
        </a>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-5 pb-6 md:px-8">
        {shots.length > 0 ? (
          <ShotStack shots={shots} table={table} />
        ) : (
          <p className="max-w-sm rounded-xl border border-line bg-ivory p-5 text-center text-muted">No shots to show yet. Check back later.</p>
        )}
      </div>
    </main>
  );
}

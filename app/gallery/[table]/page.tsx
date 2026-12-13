import { notFound } from "next/navigation";
import { connection } from "next/server";
import { readGalleryTable } from "@/lib/server/gallery";
import { parseTableNumber } from "@/lib/wall";
import { ShotStack } from "./shot-stack";

export default async function GalleryTablePage({ params }: PageProps<"/gallery/[table]">) {
  await connection();
  const table = parseTableNumber((await params).table);
  if (table === null) notFound();
  const shots = await readGalleryTable(table);
  if (!shots) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col overflow-x-clip px-6 pt-3 pb-6">
      <header>
        <a
          className="inline-flex min-h-12 items-center font-medium text-[var(--accent)] underline underline-offset-4"
          href="/gallery"
        >
          All tables
        </a>
        <h1 className="font-serif text-4xl leading-tight">Table {table}</h1>
        {shots.length > 1 && <p className="mt-1 text-sm text-stone-600">Swipe to see more shots.</p>}
      </header>

      {shots.length > 0 ? (
        <div className="my-auto w-full pt-4">
          <ShotStack shots={shots} table={table} />
        </div>
      ) : (
        <p className="mt-8 text-stone-600">No shots to show yet. Check back later.</p>
      )}
    </main>
  );
}

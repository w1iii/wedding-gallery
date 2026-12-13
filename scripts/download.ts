import { access, mkdir, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

type DownloadShot = {
  id: string;
  table_number: number;
  slot: number;
  storage_path: string;
  media_type: string;
};

function hasCode(error: unknown, code: string) {
  return error instanceof Error && "code" in error && error.code === code;
}

function fileExtension(path: string, mediaType: string) {
  const extension = extname(path).toLowerCase();
  if (/^\.[a-z0-9]{1,8}$/.test(extension)) return extension;
  return mediaType === "photo" ? ".jpg" : ".video";
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set Supabase credentials in .env.local first.");
  if (process.argv.length > 3) throw new Error("Usage: npm run download -- [output-directory]");

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const bucket = supabase.storage.from("shots");
  const output = resolve(process.argv[2] ?? "downloads");
  await mkdir(output, { recursive: true, mode: 0o700 });

  async function readPage(lastId: string | null): Promise<DownloadShot[]> {
    const query = supabase.from("shots").select("id, table_number, slot, storage_path, media_type")
      .eq("status", "visible").order("id").limit(200);
    const { data, error } = await (lastId ? query.gt("id", lastId) : query);
    if (error || !data) throw new Error("Could not list visible shots. Check project credentials and schema.");
    return data;
  }

  let written = 0;
  let skipped = 0;
  let lastId: string | null = null;
  while (true) {
    const shots = await readPage(lastId);
    if (!shots.length) break;

    for (const shot of shots) {
      lastId = shot.id;
      const folder = join(output, `table-${shot.table_number}`);
      const extension = fileExtension(shot.storage_path, shot.media_type);
      const path = join(folder, `shot-${shot.slot}-${shot.id}${extension}`);

      try {
        await access(path);
        skipped++;
        continue;
      } catch (error) {
        if (!hasCode(error, "ENOENT")) throw error;
      }

      const { data, error: downloadError } = await bucket.download(shot.storage_path);
      if (downloadError) throw new Error(`Could not download Table ${shot.table_number}, shot ${shot.slot}.`);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      try {
        await writeFile(path, new Uint8Array(await data.arrayBuffer()), { flag: "wx", mode: 0o600 });
        written++;
      } catch (error) {
        if (!hasCode(error, "EEXIST")) throw error;
        skipped++;
      }
    }
  }

  console.log(`Downloaded ${written} visible shots to ${output}. Skipped ${skipped} existing files.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not download shots.");
  process.exitCode = 1;
});

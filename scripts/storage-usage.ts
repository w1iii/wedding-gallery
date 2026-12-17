import { createClient } from "@supabase/supabase-js";
import { FREE_STORAGE_BYTES, measureStorage, STORAGE_WARNING_BYTES } from "../lib/storage-usage.ts";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Set Supabase credentials in .env.local first.");

  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const bucket = supabase.storage.from("shots");
  const { files, bytes } = await measureStorage(async (prefix, offset, limit) => {
    const { data, error } = await bucket.list(prefix, { offset, limit, sortBy: { column: "name", order: "asc" } });
    if (error || !data) throw new Error("Could not list the shots bucket. Check project credentials and bucket setup.");
    return data;
  });

  console.log(`shots: ${files} files, ${bytes.toLocaleString("en")} bytes (${(bytes / 1_000_000).toFixed(2)} MB).`);
  console.log(`This bucket uses ${((bytes / FREE_STORAGE_BYTES) * 100).toFixed(2)}% of the 1 GB Free storage allowance.`);
  if (bytes >= STORAGE_WARNING_BYTES) console.warn("Warning: the shots bucket alone is at or above 80% of the Free storage allowance.");
  console.log("Bucket snapshot only. Check Supabase Usage for organization-wide storage and bandwidth.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not measure shots storage.");
  process.exitCode = 1;
});

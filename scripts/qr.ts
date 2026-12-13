import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";

function readBaseUrl() {
  const base = URL.parse(process.env.BASE_URL ?? "");
  if (!base || !["http:", "https:"].includes(base.protocol) ||
      base.pathname !== "/" || base.username || base.password || base.search || base.hash) {
    throw new Error("Set BASE_URL to the app origin, for example https://your-wedding.vercel.app.");
  }
  return base;
}

async function main() {
  const base = readBaseUrl();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set Supabase credentials in .env.local first.");

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const destination = "qr-codes";
  await mkdir(destination, { recursive: true, mode: 0o700 });

  let count = 0;
  let lastTable = 0;
  while (true) {
    const { data: tables, error } = await supabase.from("tables")
      .select("number, secret_key").gt("number", lastTable).order("number").limit(200);
    if (error) throw new Error("Could not read tables. Check project credentials and schema.");
    if (!tables.length) break;

    for (const row of tables) {
      const link = new URL(`/t/${row.number}`, base);
      link.searchParams.set("k", row.secret_key);
      const png = await QRCode.toBuffer(link.href, { type: "png", errorCorrectionLevel: "H", width: 512, margin: 4 });
      await writeFile(join(destination, `table-${row.number}.png`), png, { mode: 0o600 });
      count++;
      lastTable = row.number;
    }
  }

  if (!count) throw new Error("No tables found. Run npm run seed -- <number-of-tables> first.");
  console.log(`Wrote ${count} table QR codes to ${destination}/. Keep these files private.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not generate QR codes.");
  process.exitCode = 1;
});

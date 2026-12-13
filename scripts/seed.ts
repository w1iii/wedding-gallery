import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

async function main() {
  const countArg = process.argv[2] ?? "";
  const count = Number(countArg);
  if (process.argv.length !== 3 || !/^[1-9]\d*$/.test(countArg) || count > 2_147_483_647) {
    throw new Error("Usage: npm run seed -- <number-of-tables>");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey || secretKey === "sb_secret_replace_me") {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");
  }

  const supabase = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const batchSize = 500;
  for (let start = 1; start <= count; start += batchSize) {
    const rows = Array.from({ length: Math.min(batchSize, count - start + 1) }, (_, offset) => ({
      number: start + offset,
      secret_key: randomBytes(24).toString("base64url"),
    }));
    const { error } = await supabase
      .from("tables")
      .upsert(rows, { onConflict: "number", ignoreDuplicates: true });
    if (error) throw new Error(`Could not seed tables (Supabase error ${error.code || "unknown"}). Check project credentials and schema.`);
  }

  console.log(`Tables 1–${count} are ready. Existing keys were kept.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not seed tables.");
  process.exitCode = 1;
});

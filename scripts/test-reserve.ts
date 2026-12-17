import assert from "node:assert/strict";
import { randomBytes, randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { MAX_MEDIA_BYTES } from "../lib/wall.ts";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Set Supabase credentials in .env.local first.");

  const base = new URL(process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000");
  if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("Use an HTTP(S) app URL.");
  const reserveUrl = new URL("/api/shots/reserve", base);
  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const table = randomInt(1_000_000_000, 2_000_000_000);
  const key = randomBytes(24).toString("base64url");

  const { error: createError } = await supabase.from("tables").insert({ number: table, secret_key: key });
  if (createError) throw new Error("Could not create isolated test table.");

  try {
    async function reserve(size: number) {
      const response = await fetch(reserveUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table, key, mediaType: "photo", contentType: "image/jpeg", size }),
        signal: AbortSignal.timeout(45_000),
      });
      const body = await response.json();
      return {
        status: response.status,
        success: typeof body.shotId === "string" && typeof body.uploadUrl === "string",
        full: body.code === "table_full",
        code: body.code,
      };
    }

    const oversized = await reserve(MAX_MEDIA_BYTES + 1);
    assert.equal(oversized.status, 413, "A file one byte over the cap must be rejected");
    assert.equal(oversized.code, "invalid_size");
    const { count, error: countError } = await supabase.from("shots").select("id", { count: "exact", head: true }).eq("table_number", table);
    assert.ok(!countError && count === 0, "The oversized request must not reserve a slot");

    const results = await Promise.allSettled(Array.from({ length: 10 }, () => reserve(MAX_MEDIA_BYTES)));
    const fulfilled = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    assert.equal(fulfilled.length, 10, "All 10 requests should receive a response");
    assert.equal(fulfilled.filter((result) => result.status === 201 && result.success).length, 5,
      `Expected five reservations; received HTTP ${fulfilled.map((result) => result.status).join(", ")}`);
    assert.equal(fulfilled.filter((result) => result.status === 409 && result.full).length, 5,
      "The other five requests should report a full table");

    const { data: rows, error } = await supabase.from("shots").select("slot, status").eq("table_number", table).order("slot");
    assert.ok(!error && rows, "Could not check reserved slots");
    assert.deepEqual(rows.map((row) => row.slot), [1, 2, 3, 4, 5]);
    assert.ok(rows.every((row) => row.status === "pending"), "Reservations must stay pending until confirmed");
    console.log("Passed: oversized request used no slot; 5 of 10 requests at the exact cap reserved slots 1–5.");
  } finally {
    // This test never uses its signed URLs. It owns only this new table and its rows.
    const { error: shotsError } = await supabase.from("shots").delete().eq("table_number", table);
    const { error: tableError } = await supabase.from("tables").delete().eq("number", table).eq("secret_key", key);
    if (shotsError || tableError) throw new Error(`Could not clean up isolated test table ${table}.`);
    console.log("Cleaned up the isolated test table.");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Reservation test failed.");
  process.exitCode = 1;
});

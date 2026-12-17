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
  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const table = randomInt(1_000_000_000, 2_000_000_000);
  const key = randomBytes(24).toString("base64url");
  const otherTable = table + 1;
  const otherKey = randomBytes(24).toString("base64url");

  const { error: createError } = await supabase.from("tables").insert([
    { number: table, secret_key: key },
    { number: otherTable, secret_key: otherKey },
  ]);
  if (createError) throw new Error("Could not create isolated test tables.");

  try {
    function post(action: "reserve" | "confirm" | "release", payload: object) {
      return fetch(new URL(`/api/shots/${action}`, base), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45_000),
      });
    }

    async function reserve(size: number) {
      const response = await post("reserve", { table, key, mediaType: "photo", contentType: "image/jpeg", size });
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

    const { data: rows, error } = await supabase.from("shots").select("id, slot, status").eq("table_number", table).order("slot");
    assert.ok(!error && rows, "Could not check reserved slots");
    assert.deepEqual(rows.map((row) => row.slot), [1, 2, 3, 4, 5]);
    assert.ok(rows.every((row) => row.status === "pending"), "Reservations must stay pending until confirmed");
    console.log("Passed: oversized request used no slot; 5 of 10 requests at the exact cap reserved slots 1–5.");

    const shotId = rows[0].id;
    for (const action of ["confirm", "release"] as const) {
      const response = await post(action, { table, key: otherKey, shotId });
      assert.equal(response.status, 403, `${action} must reject another table’s key`);
    }
    const otherCredentials = { table: otherTable, key: otherKey, shotId };
    assert.equal((await post("confirm", otherCredentials)).status, 410, "Confirmation must not find another table’s shot");
    assert.equal((await post("release", otherCredentials)).status, 200, "Release is a no-op for a shot outside the table");
    const { data: unchanged, error: verifyError } = await supabase.from("shots")
      .select("status").eq("table_number", table).eq("id", shotId).single();
    assert.ok(!verifyError && unchanged?.status === "pending", "The original reservation must remain unchanged");
    console.log("Passed: another table cannot confirm or release an existing reservation.");
  } finally {
    // This test never uploads. It owns only the two isolated tables and its reservations.
    const { error: shotsError } = await supabase.from("shots").delete().eq("table_number", table);
    const { error: tableError } = await supabase.from("tables").delete().eq("number", table).eq("secret_key", key);
    const { error: otherTableError } = await supabase.from("tables").delete().eq("number", otherTable).eq("secret_key", otherKey);
    if (shotsError || tableError || otherTableError) throw new Error(`Could not clean up isolated test tables ${table} and ${otherTable}.`);
    console.log("Cleaned up the isolated test tables.");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Reservation test failed.");
  process.exitCode = 1;
});

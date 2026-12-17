import "server-only";
import { randomUUID } from "node:crypto";
import { ShotRequestError, shotIdPattern } from "@/lib/shot-input";
import { SHOT_LIMIT, type MediaType } from "@/lib/wall";
import type { createServerSupabase } from "./supabase";

type Supabase = ReturnType<typeof createServerSupabase>;
const HOLD_MS = 10 * 60_000;

export function pendingCutoff() {
  return new Date(Date.now() - HOLD_MS).toISOString();
}

async function removeFiles(supabase: Supabase, paths: string[]) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from("shots").remove(paths);
  if (error) console.warn("Could not remove abandoned shot files. Will retry during later cleanup.");
}

export async function expirePending(supabase: Supabase, table: number) {
  const { data, error } = await supabase.from("shots").delete()
    .eq("table_number", table).eq("status", "pending").lte("created_at", pendingCutoff())
    .select("storage_path");
  if (error) throw new Error("Could not expire old shot reservations.");
  await removeFiles(supabase, data.map((row) => row.storage_path));
}

export async function releasePending(supabase: Supabase, table: number, shotId: string) {
  const { data, error } = await supabase.from("shots").delete()
    .eq("table_number", table).eq("id", shotId).eq("status", "pending").select("storage_path");
  if (error) throw new Error("Could not release the pending shot.");
  await removeFiles(supabase, data.map((row) => row.storage_path));
}

// Signed URLs can outlive reservations. Revisit old orphaned files on later reserves;
// the path is unique and a row always exists before its upload URL is issued.
export async function sweepOrphans(supabase: Supabase, table: number) {
  const { data: objects, error: listError } = await supabase.storage.from("shots").list(String(table), {
    limit: 100,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (listError) return console.warn("Could not list abandoned shot files.");

  const cutoff = pendingCutoff();
  const oldPaths = objects.filter((object) =>
    object.created_at && Date.parse(object.created_at) <= Date.parse(cutoff) &&
    shotIdPattern.test(object.name.split(".")[0]),
  ).map((object) => `${table}/${object.name}`);
  if (!oldPaths.length) return;

  const { data: rows, error: readError } = await supabase.from("shots")
    .select("storage_path").eq("table_number", table);
  if (readError) return console.warn("Could not verify which old files are still in use.");

  const inUse = new Set(rows.map((row) => row.storage_path));
  await removeFiles(supabase, oldPaths.filter((path) => !inUse.has(path)));
}

function extension(mediaType: MediaType, contentType: string) {
  if (mediaType === "photo") return "jpg";
  switch (contentType) {
    case "video/mp4": return "mp4";
    case "video/quicktime": return "mov";
    case "video/webm": return "webm";
    case "video/ogg": return "ogv";
    case "video/3gpp": return "3gp";
    case "video/x-m4v": return "m4v";
    default: return "video";
  }
}

export async function reserveShot(supabase: Supabase, table: number, mediaType: MediaType, contentType: string) {
  const shotId = randomUUID();
  const path = `${table}/${shotId}.${extension(mediaType, contentType)}`;

  // Postgres chooses the winner of every slot conflict. Reread slots before retrying
  // so this request always tries the lowest slot available in the new snapshot.
  for (let attempt = 0; attempt <= SHOT_LIMIT; attempt++) {
    const { data: rows, error: readError } = await supabase.from("shots")
      .select("slot, status").eq("table_number", table);
    if (readError) throw new Error("Could not find free shot slots.");

    const occupied = new Set(rows.map((row) => row.slot));
    let slot = 1;
    while (occupied.has(slot)) slot++;
    if (slot > SHOT_LIMIT) {
      const pending = rows.some((row) => row.status === "pending");
      throw new ShotRequestError(409, "table_full", pending
        ? "Your table’s remaining shots are being sent. Try again in a moment."
        : "Your table has used all five shots.");
    }

    const { error: insertError } = await supabase.from("shots").insert({
      id: shotId, table_number: table, slot, storage_path: path, media_type: mediaType,
    });
    if (insertError?.code === "23505") continue;
    if (insertError) throw new Error("Could not reserve a shot slot.");

    const { data, error } = await supabase.storage.from("shots")
      .createSignedUploadUrl(path, { upsert: false });
    if (error) {
      await releasePending(supabase, table, shotId);
      throw new Error("Could not sign the upload.");
    }
    return { shotId, uploadUrl: data.signedUrl };
  }

  throw new ShotRequestError(503, "busy", "That spot was just taken. Please try sending again.");
}

import "server-only";
import { timingSafeEqual } from "node:crypto";
import { SHOT_LIMIT } from "@/lib/wall";
import { createServerSupabase } from "./supabase";

type VisibleShot = {
  id: string;
  url: string;
  mediaType: "photo" | "video";
  name: string | null;
  message: string | null;
};

type TableWall = {
  shotsLeft: number;
  shots: VisibleShot[];
};

export function parseTableNumber(value: string) {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const table = Number(value);
  return table <= 2_147_483_647 ? table : null;
}

export async function hasTableKey(
  supabase: ReturnType<typeof createServerSupabase>,
  table: number,
  key: string,
) {
  if (!key || key.length > 256) return false;
  const { data: row, error: tableError } = await supabase
    .from("tables")
    .select("secret_key")
    .eq("number", table)
    .maybeSingle();

  if (tableError) throw new Error("Could not verify the table link.");
  if (!row) return false;

  const supplied = Buffer.from(key);
  const expected = Buffer.from(row.secret_key);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function readTableWall(table: number, key: string): Promise<TableWall | null> {
  const supabase = createServerSupabase();
  if (!await hasTableKey(supabase, table, key)) return null;

  const { data: shots, error: shotsError } = await supabase
    .from("shots")
    .select("id, storage_path, media_type, guest_name, message, status")
    .eq("table_number", table)
    .in("status", ["visible", "hidden"])
    .order("slot");

  if (shotsError) throw new Error("Could not load the table’s shots.");

  const bucket = supabase.storage.from("shots");
  return {
    shotsLeft: SHOT_LIMIT - shots.length,
    shots: shots.filter((shot) => shot.status === "visible").map((shot) => ({
      id: shot.id,
      url: bucket.getPublicUrl(shot.storage_path).data.publicUrl,
      mediaType: shot.media_type,
      name: shot.guest_name,
      message: shot.message,
    })),
  };
}

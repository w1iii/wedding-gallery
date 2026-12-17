import "server-only";
import { SHOT_LIMIT, type LiveShot, type MediaType, type VisibleShot } from "@/lib/wall";
import { createServerSupabase } from "./supabase";

type CoverRow = { storage_path: string; media_type: MediaType };
type GalleryRow = CoverRow & { id: string; guest_name: string | null; message: string | null };
type GallerySummary = { table: number; count: number; coverUrl: string | null };

export async function readGallery(): Promise<GallerySummary[]> {
  const supabase = createServerSupabase();
  const { data, error } = await supabase.from("tables")
    .select("number, shots(storage_path, media_type)")
    .eq("shots.status", "visible")
    .order("number")
    .order("slot", { referencedTable: "shots" });
  if (error) throw new Error("Could not load the wedding gallery.");

  const bucket = supabase.storage.from("shots");
  return data.map((row) => {
    const shots: CoverRow[] = row.shots;
    const cover = shots.find((shot) => shot.media_type === "photo");
    return {
      table: row.number,
      count: shots.length,
      coverUrl: cover ? bucket.getPublicUrl(cover.storage_path).data.publicUrl : null,
    };
  });
}

export async function readGalleryTable(table: number): Promise<VisibleShot[] | null> {
  const supabase = createServerSupabase();
  const { data, error } = await supabase.from("tables")
    .select("number, shots(id, storage_path, media_type, guest_name, message)")
    .eq("number", table)
    .eq("shots.status", "visible")
    .order("slot", { referencedTable: "shots" })
    .maybeSingle();
  if (error) throw new Error("Could not load this table’s gallery.");
  if (!data) return null;

  const bucket = supabase.storage.from("shots");
  const shots: GalleryRow[] = data.shots;
  return shots.map((shot) => ({
    id: shot.id,
    url: bucket.getPublicUrl(shot.storage_path).data.publicUrl,
    mediaType: shot.media_type,
    name: shot.guest_name,
    message: shot.message,
  }));
}

export async function readLiveShots(): Promise<LiveShot[]> {
  const supabase = createServerSupabase();
  const { data, error } = await supabase.from("shots")
    .select("id, table_number, storage_path, media_type, message")
    .eq("status", "visible")
    .order("created_at")
    .order("id");
  if (error) throw new Error("Could not load the live wall.");

  const bucket = supabase.storage.from("shots");
  return data.map((shot) => ({
    id: shot.id,
    table: shot.table_number,
    url: bucket.getPublicUrl(shot.storage_path).data.publicUrl,
    mediaType: shot.media_type,
    message: shot.message,
  }));
}

export async function readLiveWallCapacity(): Promise<number> {
  const { count, error } = await createServerSupabase().from("tables")
    .select("number", { count: "exact", head: true });
  if (error || count === null) throw new Error("Could not load the live wall capacity.");
  return count * SHOT_LIMIT;
}

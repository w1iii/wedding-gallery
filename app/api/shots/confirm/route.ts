import {
  authorizeShotRequest, isShotContentType, isShotSize, parseShotId, parseShotText,
  ShotRequestError, shotEndpoint, shotJson,
} from "@/lib/server/shot-requests";
import { pendingCutoff, releasePending } from "@/lib/server/shot-storage";
import { MAX_MEDIA_MB } from "@/lib/wall";

function expired() {
  return new ShotRequestError(410, "expired", "This upload expired. Please send it again.");
}

export const POST = shotEndpoint(async (request) => {
  const { supabase, table, body } = await authorizeShotRequest(request);
  const shotId = parseShotId(body.shotId);
  const text = parseShotText(body);
  const readShot = () => supabase.from("shots")
    .select("status, created_at, storage_path, media_type").eq("table_number", table).eq("id", shotId).maybeSingle();

  const { data: shot, error: readError } = await readShot();
  if (readError) throw new Error("Could not find the reserved shot.");
  if (!shot) throw expired();
  // Retrying after a lost response succeeds without changing text or undoing moderation.
  if (shot.status !== "pending") return shotJson({ shotId });
  if (Date.parse(shot.created_at) <= Date.parse(pendingCutoff())) throw expired();

  const { data: file, error: infoError } = await supabase.storage.from("shots").info(shot.storage_path);
  if (infoError) {
    if (infoError.status === 404 || infoError.statusCode === "404" || infoError.statusCode === "NoSuchKey") {
      throw new ShotRequestError(409, "missing_file", "The upload didn’t finish. Please send it again.");
    }
    throw new Error("Could not verify the uploaded file.");
  }
  if (!isShotSize(file.size) || !isShotContentType(shot.media_type, file.contentType)) {
    await releasePending(supabase, table, shotId);
    throw new ShotRequestError(422, "invalid_upload", `Choose a supported photo or video that is ${MAX_MEDIA_MB} MB or smaller.`);
  }

  const { data: confirmed, error: updateError } = await supabase.from("shots")
    .update({ ...text, status: "visible" })
    .eq("table_number", table).eq("id", shotId).eq("status", "pending").gt("created_at", pendingCutoff())
    .select("id").maybeSingle();
  if (updateError) throw new Error("Could not confirm the shot.");
  if (!confirmed) {
    const { data: latest, error } = await readShot();
    if (error) throw new Error("Could not verify the shot’s confirmation.");
    if (!latest || latest.status === "pending") throw expired();
  }
  return shotJson({ shotId });
});

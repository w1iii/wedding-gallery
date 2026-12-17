import { after } from "next/server";
import {
  authorizeShotRequest, isShotContentType, isShotSize, ShotRequestError, shotEndpoint, shotJson,
} from "@/lib/server/shot-requests";
import { expirePending, reserveShot, sweepOrphans } from "@/lib/server/shot-storage";
import { MAX_MEDIA_MB } from "@/lib/wall";

export const POST = shotEndpoint(async (request) => {
  const { supabase, table, body } = await authorizeShotRequest(request);
  const { mediaType, contentType, size } = body;
  if ((mediaType !== "photo" && mediaType !== "video") || !isShotContentType(mediaType, contentType)) {
    throw new ShotRequestError(400, "invalid_media", "Choose a supported photo or video.");
  }
  if (!isShotSize(size)) {
    throw new ShotRequestError(413, "invalid_size", `Choose a file that is not empty and is ${MAX_MEDIA_MB} MB or smaller.`);
  }

  await expirePending(supabase, table);
  after(() => sweepOrphans(supabase, table));

  return shotJson(await reserveShot(supabase, table, mediaType, contentType), 201);
});

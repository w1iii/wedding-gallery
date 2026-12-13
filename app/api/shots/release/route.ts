import { authorizeShotRequest, parseShotId, shotEndpoint, shotJson } from "@/lib/server/shot-requests";
import { releasePending } from "@/lib/server/shot-storage";

export const POST = shotEndpoint(async (request) => {
  const { supabase, table, body } = await authorizeShotRequest(request);
  await releasePending(supabase, table, parseShotId(body.shotId));
  return shotJson({ released: true });
});

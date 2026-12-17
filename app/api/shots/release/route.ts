import { parseReleaseInput } from "@/lib/shot-input";
import { shotEndpoint, shotJson } from "@/lib/server/shot-requests";
import { releasePending } from "@/lib/server/shot-storage";

export const POST = shotEndpoint(parseReleaseInput, async ({ supabase, table }, { shotId }) => {
  await releasePending(supabase, table, shotId);
  return shotJson({ released: true });
});

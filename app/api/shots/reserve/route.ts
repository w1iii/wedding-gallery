import { after } from "next/server";
import { parseReserveInput } from "@/lib/shot-input";
import { shotEndpoint, shotJson } from "@/lib/server/shot-requests";
import { expirePending, reserveShot, sweepOrphans } from "@/lib/server/shot-storage";

export const POST = shotEndpoint(parseReserveInput, async ({ supabase, table }, { mediaType, contentType }) => {
  await expirePending(supabase, table);
  after(() => sweepOrphans(supabase, table));

  return shotJson(await reserveShot(supabase, table, mediaType, contentType), 201);
});

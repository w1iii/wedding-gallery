import "server-only";
import { readShotInput, ShotRequestError, type ShotInputParser } from "@/lib/shot-input";
import { createServerSupabase } from "./supabase";
import { hasTableKey } from "./table-wall";

type ShotContext = Awaited<ReturnType<typeof authorizeShotRequest>>;

export function shotEndpoint<Input>(
  parse: ShotInputParser<Input>,
  handler: (context: ShotContext, input: Input) => Promise<Response>,
) {
  return async (request: Request) => {
    try {
      const { context, input } = await readShotInput(request, parse, authorizeShotRequest);
      return await handler(context, input);
    } catch (error) {
      if (error instanceof ShotRequestError) {
        return shotJson({ code: error.code, error: error.message }, error.status);
      }
      console.error("Shot request failed:", error instanceof Error ? error.message : "Unknown error");
      return shotJson({ code: "unavailable", error: "Something went wrong. Please try again." }, 503);
    }
  };
}

export function shotJson(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function authorizeShotRequest(table: number, key: string) {
  const supabase = createServerSupabase();
  if (!await hasTableKey(supabase, table, key)) {
    throw new ShotRequestError(403, "invalid_key", "Please scan the QR code on your table.");
  }
  return { table, supabase };
}

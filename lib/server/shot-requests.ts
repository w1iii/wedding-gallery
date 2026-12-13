import "server-only";
import { GREETING_LIMIT, GUEST_NAME_LIMIT, MAX_MEDIA_BYTES, type MediaType } from "@/lib/wall";
import { createServerSupabase } from "./supabase";
import { hasTableKey } from "./table-wall";

export const shotIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export class ShotRequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export function shotEndpoint(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      return await handler(request);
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

export async function authorizeShotRequest(request: Request) {
  const value: unknown = await request.json().catch(() => null);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ShotRequestError(400, "invalid_request", "Please try sending again.");
  }
  const body = value as Record<string, unknown>;
  const { table, key } = body;
  if (typeof table !== "number" || !Number.isInteger(table) || table < 1 || table > 2_147_483_647 ||
      typeof key !== "string" || !key || key.length > 256) {
    throw new ShotRequestError(403, "invalid_key", "Please scan the QR code on your table.");
  }
  const supabase = createServerSupabase();
  if (!await hasTableKey(supabase, table, key)) {
    throw new ShotRequestError(403, "invalid_key", "Please scan the QR code on your table.");
  }
  return { body, table, supabase };
}

export function parseShotId(value: unknown) {
  if (typeof value !== "string" || !shotIdPattern.test(value)) {
    throw new ShotRequestError(400, "invalid_shot", "This shot couldn’t be found. Please try again.");
  }
  return value;
}

export function isShotContentType(mediaType: MediaType, contentType: unknown): contentType is string {
  return typeof contentType === "string" && (mediaType === "photo"
    ? contentType === "image/jpeg"
    : /^video\/[a-z0-9][a-z0-9.+-]{0,62}$/.test(contentType));
}

export function isShotSize(size: unknown): size is number {
  return typeof size === "number" && Number.isSafeInteger(size) && size > 0 && size <= MAX_MEDIA_BYTES;
}

function optionalText(value: unknown, limit: number, label: string) {
  if (value == null) return null;
  if (typeof value === "string" && !value.includes("\0")) {
    const text = value.trim();
    if (Array.from(text).length <= limit) return text || null;
  }
  throw new ShotRequestError(400, "invalid_text", `${label} must be ${limit} characters or fewer.`);
}

export function parseShotText({ name, message }: Record<string, unknown>) {
  return {
    guest_name: optionalText(name, GUEST_NAME_LIMIT, "Name"),
    message: optionalText(message, GREETING_LIMIT, "Greeting"),
  };
}

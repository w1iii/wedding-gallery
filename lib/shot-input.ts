import { GREETING_LIMIT, GUEST_NAME_LIMIT, MAX_MEDIA_BYTES, MAX_MEDIA_MB, type MediaType } from "./wall.ts";

export const shotIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export class ShotRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type ShotInput<Input> = { table: number; key: string; input: Input };
export type ShotInputParser<Input> = (value: unknown) => ShotInput<Input>;

export async function readShotInput<Input, Context>(
  request: Request,
  parse: ShotInputParser<Input>,
  authorize: (table: number, key: string) => Promise<Context>,
) {
  const { table, key, input } = parse(await request.json().catch(() => null));
  return { context: await authorize(table, key), input };
}

function parseBody(value: unknown, fields: readonly string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ShotRequestError(400, "invalid_request", "Please try sending again.");
  }
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((field) => field !== "table" && field !== "key" && !fields.includes(field))) {
    throw new ShotRequestError(400, "invalid_request", "Please try sending again.");
  }
  const { table, key } = body;
  if (typeof table !== "number" || !Number.isInteger(table) || table < 1 || table > 2_147_483_647 ||
      typeof key !== "string" || !key || key.length > 256) {
    throw new ShotRequestError(403, "invalid_key", "Please scan the QR code on your table.");
  }
  return { body, table, key };
}

function parseShotId(value: unknown) {
  if (typeof value !== "string" || value.length !== 36 || !shotIdPattern.test(value)) {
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
  // PostgreSQL text cannot represent NUL or unpaired UTF-16 surrogates.
  if (typeof value === "string" && !/[\u0000\uD800-\uDFFF]/u.test(value)) {
    const text = value.trim();
    if (Array.from(text).length <= limit) return text || null;
  }
  throw new ShotRequestError(400, "invalid_text", `${label} must be valid text of ${limit} characters or fewer.`);
}

export function parseReserveInput(value: unknown): ShotInput<{ mediaType: MediaType; contentType: string }> {
  const { body, table, key } = parseBody(value, ["mediaType", "contentType", "size"]);
  const { mediaType, contentType, size } = body;
  if ((mediaType !== "photo" && mediaType !== "video") || !isShotContentType(mediaType, contentType)) {
    throw new ShotRequestError(400, "invalid_media", "Choose a supported photo or video.");
  }
  if (!isShotSize(size)) {
    throw new ShotRequestError(413, "invalid_size", `Choose a file that is not empty and is ${MAX_MEDIA_MB} MB or smaller.`);
  }
  return { table, key, input: { mediaType, contentType } };
}

export function parseConfirmInput(value: unknown) {
  const { body, table, key } = parseBody(value, ["shotId", "name", "message"]);
  const shotId = parseShotId(body.shotId);
  const text = {
    guest_name: optionalText(body.name, GUEST_NAME_LIMIT, "Name"),
    message: optionalText(body.message, GREETING_LIMIT, "Greeting"),
  };
  return { table, key, input: { shotId, text } };
}

export function parseReleaseInput(value: unknown) {
  const { body, table, key } = parseBody(value, ["shotId"]);
  return { table, key, input: { shotId: parseShotId(body.shotId) } };
}

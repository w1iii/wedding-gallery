export const SHOT_LIMIT = 5;
export const GUEST_NAME_LIMIT = 40;
export const GREETING_LIMIT = 140;
export const MAX_MEDIA_MB = 10;
export const MAX_MEDIA_BYTES = MAX_MEDIA_MB * 1_000_000;
export const MAX_VIDEO_SECONDS = 10;
export const VIDEO_RECORDING_TOLERANCE_SECONDS = 0.5;

export type MediaType = "photo" | "video";

export type VisibleShot = {
  id: string;
  url: string;
  mediaType: MediaType;
  name: string | null;
  message: string | null;
};

export type LiveShot = Pick<VisibleShot, "id" | "url" | "mediaType" | "message"> & { table: number };

export function parseTableNumber(value: string) {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const table = Number(value);
  return table <= 2_147_483_647 ? table : null;
}

// Seek just into the clip so a paused video can show a frame without autoplay.
export function videoPreviewSrc(url: string) {
  return `${url}#t=0.001`;
}

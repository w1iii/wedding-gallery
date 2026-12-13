export const SHOT_LIMIT = 5;
export const GUEST_NAME_LIMIT = 40;
export const GREETING_LIMIT = 140;
export const MAX_MEDIA_BYTES = 50_000_000;
export const MAX_VIDEO_SECONDS = 10.5;

export type MediaType = "photo" | "video";

// Seek just into the clip so a paused video can show a frame without autoplay.
export function videoPreviewSrc(url: string) {
  return `${url}#t=0.001`;
}

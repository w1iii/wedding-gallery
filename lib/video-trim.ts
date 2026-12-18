import { MAX_VIDEO_SECONDS } from "./wall.ts";

// Use tenths of a second for the controls so the selection never rounds past the limit.
export const TRIM_TICKS_PER_SECOND = 10;
export const MIN_TRIM_TICKS = 5;

export type VideoTrim = { start: number; length: number };

export function maxTrimLength(durationTicks: number, startTicks: number) {
  return Math.min(MAX_VIDEO_SECONDS * TRIM_TICKS_PER_SECOND, durationTicks - startTicks);
}

export function clampVideoTrim(durationTicks: number, trim: VideoTrim): VideoTrim {
  const start = Math.max(0, Math.min(trim.start, durationTicks - MIN_TRIM_TICKS));
  const length = Math.max(MIN_TRIM_TICKS, Math.min(trim.length, maxTrimLength(durationTicks, start)));
  return { start, length };
}

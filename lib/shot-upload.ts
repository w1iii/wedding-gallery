"use client";

import { MAX_MEDIA_MB } from "./wall";

export class UploadError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export async function postShot<T>(action: "reserve" | "confirm" | "release", body: object) {
  const response = await fetch(`/api/shots/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new UploadError(data?.code ?? "unavailable", data?.error ?? "Something went wrong. Please try again.");
  }
  return data as T;
}

export function resizePhoto(image: HTMLImageElement): Promise<Blob> {
  const ratio = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const context = canvas.getContext("2d", { alpha: false });

  return new Promise((resolve, reject) => {
    const failed = () => reject(new UploadError("invalid_media", "We couldn’t prepare that photo. Try choosing another."));
    if (!context || !image.naturalWidth || !image.naturalHeight) return failed();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob?.type === "image/jpeg") resolve(blob);
      else failed();
    }, "image/jpeg", 0.82);
  });
}

export function uploadDirect(url: string, blob: Blob, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const fail = () => reject(new UploadError("upload_failed", "The upload didn’t finish. Please try sending again."));
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else if (xhr.status === 413) reject(new UploadError("invalid_size", `Choose a file that is ${MAX_MEDIA_MB} MB or smaller.`));
      else fail();
    });
    xhr.addEventListener("error", fail);
    xhr.addEventListener("timeout", fail);
    xhr.addEventListener("abort", fail);
    xhr.open("PUT", url);
    xhr.timeout = 9 * 60_000;
    xhr.setRequestHeader("Content-Type", blob.type);
    xhr.send(blob);
  });
}

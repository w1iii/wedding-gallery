"use client";

import { UploadError } from "./shot-upload";
import { MAX_MEDIA_BYTES, MAX_MEDIA_MB, MAX_VIDEO_SECONDS } from "./wall";

export const MAX_VIDEO_SOURCE_BYTES = 150_000_000;

const formats = [
  "video/mp4;codecs=avc1.42001f,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp8,opus",
];

function checkTrimmedDuration(blob: Blob, signal: AbortSignal, fail: () => void, done: () => void) {
  const clip = document.createElement("video");
  const url = URL.createObjectURL(blob);
  const cleanup = () => {
    window.clearTimeout(timeout);
    signal.removeEventListener("abort", cleanup);
    clip.removeAttribute("src");
    clip.load();
    URL.revokeObjectURL(url);
  };
  const timeout = window.setTimeout(fail, 5_000);
  signal.addEventListener("abort", cleanup, { once: true });
  clip.preload = "metadata";
  clip.addEventListener("error", fail, { signal });
  clip.addEventListener("loadedmetadata", () => {
    if (clip.duration > 0 && clip.duration <= MAX_VIDEO_SECONDS) done();
    else fail();
  }, { signal });
  clip.src = url;
}

export async function compressVideo(
  preview: HTMLVideoElement,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
  trim?: { start: number; end: number },
): Promise<Blob> {
  const failure = trim
    ? "We couldn’t trim this video in your browser. Try a shorter selection or trim it in your photo app first."
    : "We couldn’t make a smaller copy. Try HD at 30 fps or record a shorter clip.";
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  const mimeType = typeof MediaRecorder !== "undefined" && formats.find((format) => MediaRecorder.isTypeSupported(format));
  if (!mimeType || !context || !canvas.captureStream || typeof AudioContext === "undefined" ||
      !preview.videoWidth || !preview.videoHeight) {
    throw new UploadError("compression_failed", failure);
  }

  // Keep the source untouched and play a separate copy into the encoder, not the speakers.
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.src = preview.currentSrc || preview.src;
  preview.pause();

  const scale = Math.min(1, 1280 / Math.max(preview.videoWidth, preview.videoHeight),
    720 / Math.min(preview.videoWidth, preview.videoHeight));
  canvas.width = Math.max(2, Math.floor(preview.videoWidth * scale / 2) * 2);
  canvas.height = Math.max(2, Math.floor(preview.videoHeight * scale / 2) * 2);

  const listeners = new AbortController();
  let audio: AudioContext | undefined;
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let frames = 0;
  let deadline = 0;
  let trimTimer = 0;
  try {
    signal.throwIfAborted();
    audio = new AudioContext();
    const destination = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(destination);
    stream = canvas.captureStream(30);
    for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
    const recording = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000, audioBitsPerSecond: 128_000 });
    recorder = recording;
    const options = { signal: listeners.signal };
    const chunks: Blob[] = [];
    let bytes = 0;

    return await new Promise<Blob>((resolve, reject) => {
      const fail = () => reject(new UploadError("compression_failed", failure));
      const interrupted = () => reject(new UploadError("compression_failed", "Keep this page open while the video is being prepared, then try again."));
      const start = trim?.start ?? 0;
      const end = trim?.end ?? preview.duration;
      const stop = () => {
        if (recording.state !== "recording") return;
        window.clearInterval(frames);
        window.clearTimeout(trimTimer);
        recording.stop();
        video.pause();
      };
      const draw = () => {
        if (trim && video.currentTime >= end) return stop();
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        onProgress(Math.max(0, Math.min(99, Math.round((video.currentTime - start) / (end - start) * 100))));
      };

      signal.addEventListener("abort", interrupted, options);
      document.addEventListener("visibilitychange", () => { if (document.hidden) interrupted(); }, options);
      video.addEventListener("error", fail, options);
      recording.addEventListener("error", fail, options);
      recording.addEventListener("dataavailable", ({ data }) => {
        if (!data.size) return;
        bytes += data.size;
        if (bytes > MAX_MEDIA_BYTES) {
          reject(new UploadError("invalid_size", `The smaller copy is still over ${MAX_MEDIA_MB} MB. Try a shorter clip.`));
        } else {
          chunks.push(data);
        }
      }, options);
      recording.addEventListener("stop", () => {
        const type = (chunks[0]?.type || recording.mimeType || mimeType).split(";")[0];
        if (!chunks.length || (type !== "video/mp4" && type !== "video/webm")) return fail();
        const blob = new Blob(chunks, { type });
        if (trim) checkTrimmedDuration(blob, options.signal, fail, () => resolve(blob));
        else resolve(blob);
      }, options);
      video.addEventListener("ended", () => {
        if (recording.state === "recording") stop();
      }, options);

      deadline = window.setTimeout(fail, 25_000);
      if (trim) video.currentTime = trim.start;
      // Invoke both before awaiting anything so iPhone playback has user activation.
      void Promise.all([audio!.resume(), video.play()]).then(() => {
        if (listeners.signal.aborted) return;
        if (trim) {
          if (video.seeking || Math.abs(video.currentTime - start) > 0.2 || video.currentTime >= end) return fail();
          // Leave room for the final audio/video frame when the selection reaches the cap.
          trimTimer = window.setTimeout(stop, Math.min(end - start, MAX_VIDEO_SECONDS - 0.12) * 1000);
          recording.start();
        } else {
          recording.start(500);
        }
        draw();
        frames = window.setInterval(draw, 1000 / 30);
      }).catch(fail);
    });
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw new UploadError("compression_failed", failure);
  } finally {
    listeners.abort();
    window.clearTimeout(deadline);
    window.clearInterval(frames);
    window.clearTimeout(trimTimer);
    if (recorder?.state === "recording") recorder.stop();
    stream?.getTracks().forEach((track) => track.stop());
    video.pause();
    video.removeAttribute("src");
    video.load();
    void audio?.close().catch(() => {});
  }
}

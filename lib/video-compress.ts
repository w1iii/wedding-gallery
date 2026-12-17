"use client";

import { UploadError } from "./shot-upload";
import { MAX_MEDIA_BYTES, MAX_MEDIA_MB } from "./wall";

export const MAX_VIDEO_SOURCE_BYTES = 150_000_000;

const formats = [
  "video/mp4;codecs=avc1.42001f,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp8,opus",
];
const failure = "We couldn’t make a smaller copy. Try HD at 30 fps or record a shorter clip.";

export async function compressVideo(
  preview: HTMLVideoElement,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<Blob> {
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
      const interrupted = () => reject(new UploadError("compression_failed", "Keep this page open while the video is being compressed, then try again."));
      const draw = () => {
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        onProgress(Math.min(99, Math.round(video.currentTime / preview.duration * 100)));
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
        resolve(new Blob(chunks, { type }));
      }, options);
      video.addEventListener("ended", () => {
        if (recording.state === "recording") recording.stop();
        else fail();
      }, options);

      deadline = window.setTimeout(fail, 25_000);
      // Invoke both before awaiting anything so iPhone playback has user activation.
      void Promise.all([audio!.resume(), video.play()]).then(() => {
        if (listeners.signal.aborted) return;
        recording.start(500);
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
    if (recorder?.state === "recording") recorder.stop();
    stream?.getTracks().forEach((track) => track.stop());
    video.pause();
    video.removeAttribute("src");
    video.load();
    void audio?.close().catch(() => {});
  }
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { postShot, resizePhoto, uploadDirect, UploadError } from "@/lib/shot-upload";
import { compressVideo, MAX_VIDEO_SOURCE_BYTES } from "@/lib/video-compress";
import { GREETING_LIMIT, GUEST_NAME_LIMIT, MAX_MEDIA_BYTES, MAX_MEDIA_MB, MAX_VIDEO_SECONDS, VIDEO_RECORDING_TOLERANCE_SECONDS, type MediaType } from "@/lib/wall";

const captureOptions = [
  { source: "camera", kind: "photo", label: "Take photo", accept: "image/*", capture: "environment", retryLabel: "Retake photo" },
  { source: "video", kind: "video", label: "Record video", accept: "video/*", capture: "environment", retryLabel: "Record again" },
  { source: "library", kind: "photo", label: "Upload photo", accept: "image/*", capture: undefined, retryLabel: "Choose another photo" },
  { source: "video-library", kind: "video", label: "Upload video", accept: "video/*", capture: undefined, retryLabel: "Choose another video" },
] as const;

type CaptureOption = (typeof captureOptions)[number];

function CaptureIcon({ source }: { source: CaptureOption["source"] }) {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
      {source === "camera" ? (
        <>
          <path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
          <circle cx="12" cy="13" r="3.5" />
        </>
      ) : source === "video" ? (
        <>
          <rect x="3" y="6" width="12" height="12" rx="2" />
          <path d="m15 10 6-3v10l-6-3" />
        </>
      ) : (
        <>
          <path d="M12 16V4m-4 4 4-4 4 4" />
          <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </>
      )}
    </svg>
  );
}

type Preview = { url: string; kind: MediaType; file: File; option: CaptureOption };
type Stage = "preparing" | "compressing" | "uploading" | "confirming" | null;

export function ShotComposer({ table }: { table: number }) {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewReady, setPreviewReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stage, setStage] = useState<Stage>(null);
  const [progress, setProgress] = useState(0);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const previewUrl = useRef<string | null>(null);
  const photo = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const compressedVideo = useRef<Blob | null>(null);
  const compression = useRef<AbortController | null>(null);
  const inputs = {
    camera: useRef<HTMLInputElement>(null),
    video: useRef<HTMLInputElement>(null),
    library: useRef<HTMLInputElement>(null),
    "video-library": useRef<HTMLInputElement>(null),
  };
  const inFlight = useRef(false);
  const locked = stage !== null || confirmId !== null;

  useEffect(() => {
    return () => {
      compression.current?.abort();
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  function clearPreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    compressedVideo.current = null;
    setPreview(null);
    setPreviewReady(false);
    setError("");
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>, option: CaptureOption) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    clearPreview();
    setNotice("");
    const { kind } = option;
    if (!file.type.startsWith(kind === "photo" ? "image/" : "video/")) {
      setError(kind === "photo" ? "We couldn’t open that photo. Try another image." : "We couldn’t open that video. Try another clip.");
      return;
    }
    if (kind === "video" && file.size > MAX_VIDEO_SOURCE_BYTES) {
      setError("This video is too large to compress on your phone. Try a smaller clip.");
      return;
    }

    const url = URL.createObjectURL(file);
    previewUrl.current = url;
    setPreview({ url, kind, file, option });
  }

  function showPreviewError(url: string, message = "We couldn’t preview that shot. Try another file.") {
    if (previewUrl.current !== url) return;
    clearPreview();
    setError(message);
  }

  function checkDuration({ url, option }: Preview, duration: number) {
    if (previewUrl.current !== url) return;
    const maxDuration = MAX_VIDEO_SECONDS + (option.source === "video" ? VIDEO_RECORDING_TOLERANCE_SECONDS : 0);
    if (!Number.isFinite(duration) || duration <= 0) {
      showPreviewError(url, "We couldn’t check this video’s length. Try another clip.");
    } else if (duration > maxDuration) {
      showPreviewError(url, `This video is too long. Use a clip of ${MAX_VIDEO_SECONDS} seconds or less.`);
    } else {
      setPreviewReady(true);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !preview || !previewReady) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const credentials = { table, key: new URLSearchParams(window.location.search).get("k") };
    let shotId = confirmId;
    let uploaded = confirmId !== null;
    inFlight.current = true;
    setError("");
    setNotice("");

    try {
      if (!shotId) {
        setStage("preparing");
        let file: Blob = preview.file;
        if (preview.kind === "photo" && photo.current) {
          file = await resizePhoto(photo.current);
        } else if (preview.kind === "video" && file.size > MAX_MEDIA_BYTES) {
          if (!compressedVideo.current) {
            if (!video.current) throw new UploadError("compression_failed", "We couldn’t open that video. Try another clip.");
            setStage("compressing");
            setProgress(0);
            compression.current = new AbortController();
            compressedVideo.current = await compressVideo(video.current, compression.current.signal, setProgress);
          }
          file = compressedVideo.current;
        }
        if (file.size > MAX_MEDIA_BYTES) {
          throw new UploadError("invalid_size", `This ${preview.kind} is too large. Try another shot of ${MAX_MEDIA_MB} MB or less.`);
        }
        const reservation = await postShot<{ shotId: string; uploadUrl: string }>("reserve", {
          ...credentials, mediaType: preview.kind, contentType: file.type, size: file.size,
        });
        shotId = reservation.shotId;
        setProgress(0);
        setStage("uploading");
        await uploadDirect(reservation.uploadUrl, file, setProgress);
        uploaded = true;
        setConfirmId(shotId);
      }

      setStage("confirming");
      await postShot("confirm", { ...credentials, shotId, name: fields.get("name"), message: fields.get("message") });
      setConfirmId(null);
      form.reset();
      clearPreview();
      setNotice("Shot sent!");
      router.refresh();
    } catch (failure) {
      const code = failure instanceof UploadError ? failure.code : "";
      if (shotId && (!uploaded || ["expired", "missing_file", "invalid_upload"].includes(code))) {
        setConfirmId(null);
        // If the network is down, the server will reclaim the hold after 10 minutes.
        await postShot("release", { ...credentials, shotId }).catch(() => {});
      }
      setError(failure instanceof UploadError ? failure.message : "Couldn’t finish sending. Please try again.");
      if (code === "table_full") router.refresh();
    } finally {
      compression.current = null;
      setStage(null);
      inFlight.current = false;
    }
  }

  return (
    <form aria-label="Share a shot" onSubmit={send}>
      <div className="grid gap-2 min-[360px]:grid-cols-2">
        {captureOptions.map((option) => (
          <label key={option.source} className="relative flex">
            <input
              accept={option.accept}
              aria-describedby={option.kind === "video" ? `capture-${option.source}-limit` : undefined}
              aria-labelledby={`capture-${option.source}-label`}
              capture={option.capture}
              className="peer sr-only"
              disabled={locked}
              onChange={(event) => selectFile(event, option)}
              ref={inputs[option.source]}
              type="file"
            />
            <span className={`flex min-h-16 w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-start text-sm leading-tight font-bold peer-disabled:cursor-default peer-disabled:opacity-60 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-navy sm:px-4 ${option.source === "camera" ? "border-navy bg-navy text-white hover:bg-navy/90" : "border-line bg-white text-navy hover:bg-paper"}`}>
              <CaptureIcon source={option.source} />
              <span>
                <span id={`capture-${option.source}-label`} className="block">{option.label}</span>
                {option.kind === "video" && <span id={`capture-${option.source}-limit`} className="mt-0.5 block text-xs font-normal text-muted">{MAX_VIDEO_SECONDS}-second max</span>}
              </span>
            </span>
          </label>
        ))}
      </div>

      {error && <p className="mt-3 rounded-lg border border-line bg-ivory p-3 text-sm font-bold text-navy" role="alert">{error}</p>}
      {notice && <p className="mt-3 rounded-lg border border-line bg-ivory p-3 text-sm" role="status">{notice}</p>}

      <div hidden={!preview} className={`mt-4 rounded-xl border border-line bg-white p-3 sm:p-4${previewReady ? " wedding-enter wedding-enter-rise" : ""}`}>
        {preview && (
          <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
              <h3 className="font-serif text-2xl leading-tight">Preview</h3>
              <button
                className="min-h-12 rounded px-2 text-sm font-bold text-navy underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:opacity-60"
                disabled={locked}
                onClick={() => inputs[preview.option.source].current?.click()}
                type="button"
              >
                {preview.option.retryLabel}
              </button>
            </div>
            {preview.kind === "photo" ? (
              <img
                alt="Your photo preview"
                className="max-h-80 w-full rounded-lg bg-paper object-contain"
                key={preview.url}
                onError={() => showPreviewError(preview.url)}
                onLoad={() => { if (previewUrl.current === preview.url) setPreviewReady(true); }}
                ref={photo}
                src={preview.url}
              />
            ) : (
              <video
                aria-label="Your video preview"
                className="max-h-80 w-full rounded-lg bg-paper"
                controls
                key={preview.url}
                onError={() => showPreviewError(preview.url)}
                onLoadedMetadata={(event) => checkDuration(preview, event.currentTarget.duration)}
                playsInline
                preload="metadata"
                ref={video}
                src={preview.url}
              />
            )}
            {preview.kind === "video" && preview.file.size > MAX_MEDIA_BYTES && (
              <p className="mt-2 text-sm text-muted">We’ll make a smaller copy before sending. Your original won’t be changed.</p>
            )}
          </>
        )}

        <div className="mt-4 grid gap-4">
          <label className="grid gap-1 text-sm font-bold">
            Name (optional)
            <input className="min-h-12 rounded-lg border border-line bg-white px-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-navy" maxLength={GUEST_NAME_LIMIT} name="name" readOnly={locked} type="text" />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Greeting (optional)
            <textarea className="min-h-20 rounded-lg border border-line bg-white p-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-navy" maxLength={GREETING_LIMIT} name="message" readOnly={locked} rows={2} />
          </label>
          <button className="button-primary" disabled={!previewReady || stage !== null} type="submit">
            {error || confirmId ? "Retry Send" : "Send"}
          </button>
          {stage && (
            <div aria-live="polite" className="text-sm text-muted">
              {stage === "preparing" ? "Preparing your shot…" : stage === "compressing" ? (
                <>
                  <p>Compressing video… {progress}%</p>
                  <progress aria-label="Video compression progress" className="mt-1 w-full accent-navy" max={100} value={progress} />
                </>
              ) : stage === "confirming" ? "Finishing up…" : (
                <>
                  <p>Uploading… {progress}%</p>
                  <progress aria-label="Upload progress" className="mt-1 w-full accent-navy" max={100} value={progress} />
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

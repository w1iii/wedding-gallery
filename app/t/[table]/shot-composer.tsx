"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { postShot, resizePhoto, uploadDirect, UploadError } from "@/lib/shot-upload";
import { GREETING_LIMIT, GUEST_NAME_LIMIT, MAX_MEDIA_BYTES, MAX_VIDEO_SECONDS, videoPreviewSrc, type MediaType } from "@/lib/wall";

const pickers = [
  { label: "Take photo", accept: "image/*", capture: "environment" },
  { label: "Record video", accept: "video/*", capture: "environment" },
  { label: "Choose from phone", accept: "image/*,video/*", capture: undefined },
] as const;

type Preview = { url: string; kind: MediaType; file: File };
type Stage = "preparing" | "uploading" | "confirming" | null;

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
  const inFlight = useRef(false);
  const locked = stage !== null || confirmId !== null;

  useEffect(() => {
    return () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  function clearPreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(null);
    setPreviewReady(false);
    setError("");
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    clearPreview();
    setNotice("");
    const kind = file.type.startsWith("image/") ? "photo" : file.type.startsWith("video/") ? "video" : null;
    if (!kind) {
      setError("Choose a photo or video to continue.");
      return;
    }
    if (kind === "video" && file.size > MAX_MEDIA_BYTES) {
      setError("This video is too large. Choose a video that is 50 MB or smaller.");
      return;
    }

    const url = URL.createObjectURL(file);
    previewUrl.current = url;
    setPreview({ url, kind, file });
  }

  function showPreviewError(url: string, message = "We couldn’t preview that file. Try taking a new shot or choosing another file.") {
    if (previewUrl.current !== url) return;
    clearPreview();
    setError(message);
  }

  function checkDuration(url: string, duration: number) {
    if (previewUrl.current !== url) return;
    if (!Number.isFinite(duration) || duration <= 0) {
      showPreviewError(url, "We couldn’t check this video’s length. Try recording it again.");
    } else if (duration > MAX_VIDEO_SECONDS) {
      showPreviewError(url, "This video is too long. Choose or record a clip of 10 seconds or less.");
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
        const file = preview.kind === "photo" && photo.current ? await resizePhoto(photo.current) : preview.file;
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
      setStage(null);
      inFlight.current = false;
    }
  }

  return (
    <form aria-label="Share a shot" onSubmit={send}>
      <div className="grid grid-cols-2 gap-2">
        {pickers.map((picker, index) => (
          <label key={picker.label} className={index === 2 ? "col-span-2" : ""}>
            <input
              accept={picker.accept}
              capture={picker.capture}
              className="peer sr-only"
              disabled={locked}
              onChange={selectFile}
              type="file"
            />
            <span className="button-secondary w-full cursor-pointer bg-ivory px-2 hover:bg-paper peer-disabled:cursor-default peer-disabled:opacity-60 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-navy">
              {picker.label}
            </span>
          </label>
        ))}
      </div>

      {error && <p className="mt-3 rounded-lg border border-line bg-ivory p-3 text-sm font-bold text-navy" role="alert">{error}</p>}
      {notice && <p className="mt-3 rounded-lg border border-line bg-ivory p-3 text-sm" role="status">{notice}</p>}

      <div hidden={!preview} className="mt-5 rounded-xl border border-line bg-ivory p-4">
        {preview && (
          <>
            {preview.kind === "photo" ? (
              <img
                alt="Your photo preview"
                className={`max-h-80 w-full rounded-lg bg-paper object-contain${previewReady ? " wedding-enter" : ""}`}
                key={preview.url}
                onError={() => showPreviewError(preview.url)}
                onLoad={() => { if (previewUrl.current === preview.url) setPreviewReady(true); }}
                ref={photo}
                src={preview.url}
              />
            ) : (
              <video
                aria-label="Your video preview"
                className={`max-h-80 w-full rounded-lg bg-paper${previewReady ? " wedding-enter" : ""}`}
                controls
                key={preview.url}
                onError={() => showPreviewError(preview.url)}
                onLoadedMetadata={(event) => checkDuration(preview.url, event.currentTarget.duration)}
                playsInline
                preload="auto"
                src={videoPreviewSrc(preview.url)}
              />
            )}
            <button className="min-h-12 rounded text-sm font-bold text-navy underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-navy disabled:opacity-60" disabled={locked} onClick={clearPreview} type="button">
              Retake or choose again
            </button>
          </>
        )}

        <div className="mt-2 grid gap-4">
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
              {stage === "preparing" ? "Preparing your shot…" : stage === "confirming" ? "Finishing up…" : (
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

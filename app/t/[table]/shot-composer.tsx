"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { GREETING_LIMIT, GUEST_NAME_LIMIT } from "@/lib/wall";

const pickers = [
  { label: "Take photo", accept: "image/*", capture: "environment" },
  { label: "Record video", accept: "video/*", capture: "environment" },
  { label: "Choose from phone", accept: "image/*,video/*", capture: undefined },
] as const;

type Preview = { url: string; kind: "photo" | "video" };

export function ShotComposer() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const previewUrl = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  function clearPreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(null);
    setError("");
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    clearPreview();
    const kind = file.type.startsWith("image/") ? "photo" : file.type.startsWith("video/") ? "video" : null;
    if (!kind) {
      setError("Choose a photo or video to continue.");
      return;
    }

    const url = URL.createObjectURL(file);
    previewUrl.current = url;
    setPreview({ url, kind });
  }

  function showPreviewError(url: string) {
    if (previewUrl.current !== url) return;
    clearPreview();
    setError("We couldn’t preview that file. Try taking a new shot or choosing another file.");
  }

  return (
    <section aria-label="Share a shot">
      <div className="grid grid-cols-2 gap-2">
        {pickers.map((picker, index) => (
          <label key={picker.label} className={index === 2 ? "col-span-2" : ""}>
            <input
              accept={picker.accept}
              capture={picker.capture}
              className="peer sr-only"
              onChange={selectFile}
              type="file"
            />
            <span className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-stone-300 px-3 text-center font-medium peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]">
              {picker.label}
            </span>
          </label>
        ))}
      </div>

      {error && <p className="mt-3 text-sm text-[var(--accent)]" role="alert">{error}</p>}

      <div hidden={!preview} className="mt-5">
        {preview && (
          <>
            {preview.kind === "photo" ? (
              <img alt="Your photo preview" className="max-h-80 w-full rounded-lg bg-stone-100 object-contain" onError={() => showPreviewError(preview.url)} src={preview.url} />
            ) : (
              <video aria-label="Your video preview" className="max-h-80 w-full rounded-lg bg-stone-100" controls onError={() => showPreviewError(preview.url)} playsInline preload="metadata" src={preview.url} />
            )}
            <button className="min-h-12 font-medium text-[var(--accent)] underline underline-offset-4" onClick={clearPreview} type="button">
              Retake or choose again
            </button>
          </>
        )}

        <div className="mt-2 grid gap-4">
          <label className="grid gap-1 text-sm font-medium">
            Name (optional)
            <input className="min-h-12 rounded-lg border border-stone-300 px-3 text-base" maxLength={GUEST_NAME_LIMIT} name="name" type="text" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Greeting (optional)
            <textarea className="min-h-20 rounded-lg border border-stone-300 p-3 text-base" maxLength={GREETING_LIMIT} name="message" rows={2} />
          </label>
          <button className="min-h-12 rounded-lg bg-stone-200 font-medium text-stone-600" disabled type="button">
            Send
          </button>
          <p className="text-sm text-stone-600">Sending isn’t available yet.</p>
        </div>
      </div>
    </section>
  );
}

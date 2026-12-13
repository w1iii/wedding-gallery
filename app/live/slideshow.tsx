"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { LiveShot } from "@/lib/wall";
import { startSlideshow, updateSlideshow } from "./slideshow-state";
import "./slideshow.css";

const PHOTO_MS = 6_000;
const POLL_MS = 5_000;
const VIDEO_FALLBACK_MS = 20_000;
const controlClass = "inline-flex min-h-12 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium disabled:opacity-40";

function SlideVideo({ url, playing, onFinished }: { url: string; playing: boolean; onFinished: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || !playing || unavailable) return;
    video.muted = true;
    void video.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) setUnavailable(true);
    });
    return () => video.pause();
  }, [playing, unavailable]);

  useEffect(() => {
    if (!unavailable || !playing) return;
    const timer = window.setTimeout(onFinished, PHOTO_MS);
    return () => window.clearTimeout(timer);
  }, [onFinished, playing, unavailable]);

  return (
    <>
      <video
        aria-label="Wedding video"
        className="h-full w-full object-contain"
        muted
        onEnded={onFinished}
        onError={() => setUnavailable(true)}
        playsInline
        ref={ref}
        src={url}
      />
      {unavailable && <p className="absolute inset-0 grid place-items-center bg-stone-100 p-4 text-center text-stone-600">This video can’t play in this browser.</p>}
    </>
  );
}

export function LiveSlideshow({ coupleNames, initialShots }: { coupleNames: string; initialShots: LiveShot[] | null }) {
  const [state, dispatch] = useReducer(updateSlideshow, initialShots ?? [], startSlideshow);
  const [offline, setOffline] = useState(initialShots === null);
  const [fullscreen, setFullscreen] = useState(false);
  const [supportsFullscreen, setSupportsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const screen = useRef<HTMLElement>(null);
  const shot = state.shots.find((item) => item.id === state.activeId);
  const shotId = shot?.id;
  const mediaType = shot?.mediaType;
  const { paused, waiting } = state;
  const finishSlide = useCallback(() => {
    if (shotId) dispatch({ type: "advance", from: shotId });
  }, [shotId]);

  useEffect(() => {
    let stopped = false;
    let request: AbortController | null = null;
    let timer = window.setTimeout(refresh, POLL_MS);

    async function refresh() {
      const controller = new AbortController();
      request = controller;
      const deadline = window.setTimeout(() => controller.abort(), POLL_MS);
      try {
        const response = await fetch("/api/live/shots", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Live feed unavailable.");
        const { shots }: { shots: LiveShot[] } = await response.json();
        if (stopped) return;
        dispatch({ type: "refresh", shots });
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      } finally {
        window.clearTimeout(deadline);
        if (!stopped) timer = window.setTimeout(refresh, POLL_MS);
      }
    }

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      request?.abort();
    };
  }, []);

  useEffect(() => {
    if (!shotId || paused || waiting) return;
    const timer = window.setTimeout(
      () => dispatch({ type: "advance", from: shotId }),
      mediaType === "video" ? VIDEO_FALLBACK_MS : PHOTO_MS,
    );
    return () => window.clearTimeout(timer);
  }, [mediaType, paused, shotId, waiting]);

  useEffect(() => {
    setSupportsFullscreen(Boolean(document.fullscreenEnabled));
    const sync = () => setFullscreen(document.fullscreenElement === screen.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  async function toggleFullscreen() {
    const element = screen.current;
    if (!element) return;
    setFullscreenError(false);
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      setFullscreenError(true);
    }
  }

  return (
    <main className="live-screen flex min-h-dvh w-full flex-col px-4 py-4 sm:px-8" ref={screen}>
      <header className="mx-auto w-full max-w-6xl">
        <p className="text-sm font-medium text-[var(--accent)]">{coupleNames}</p>
        <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Live slideshow</h1>
      </header>

      <div className="grid flex-1 place-items-center py-5">
        <div className="live-holder">
          <figure className="live-polaroid">
            <div className="live-polaroid-window relative">
              {shot?.mediaType === "photo" ? (
                <img alt={`Photo from Table ${shot.table}`} className="h-full w-full object-contain" src={shot.url} />
              ) : shot ? (
                <SlideVideo
                  key={shot.id}
                  onFinished={finishSlide}
                  playing={!paused && !waiting}
                  url={shot.url}
                />
              ) : (
                <p className="grid h-full place-items-center px-4 text-center font-serif text-2xl text-stone-600">
                  {offline ? "Checking for shots…" : "Waiting for the first shot"}
                </p>
              )}
            </div>
            <figcaption className="live-polaroid-caption">
              {shot ? (
                <>
                  <p className="text-sm font-medium text-[var(--accent)]">
                    {shot.name ? `${shot.name} · ` : ""}Table {shot.table}
                  </p>
                  {shot.message && <p className="mt-1 font-serif text-lg leading-snug sm:text-2xl">{shot.message}</p>}
                </>
              ) : (
                <p className="text-sm text-stone-600">New photos and videos appear here as guests send them.</p>
              )}
            </figcaption>
          </figure>
        </div>
      </div>

      <footer className="mx-auto w-full max-w-6xl">
        {offline && <p className="mb-2 text-sm text-stone-600" role="status">Reconnecting to the photo wall…</p>}
        {fullscreenError && <p className="mb-2 text-sm text-stone-600" role="status">Fullscreen isn’t available in this browser.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button className={controlClass} disabled={!shot} onClick={() => dispatch({ type: "toggle-pause" })} type="button">
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            className={controlClass}
            disabled={state.shots.length < 2}
            onClick={() => { if (shotId) dispatch({ type: "advance", from: shotId, manual: true }); }}
            type="button"
          >
            Next shot
          </button>
          {supportsFullscreen && (
            <button className={controlClass} onClick={toggleFullscreen} type="button">
              {fullscreen ? "Exit fullscreen" : "Fullscreen"}
            </button>
          )}
          <a className="inline-flex min-h-12 items-center px-2 text-sm font-medium text-[var(--accent)] underline underline-offset-4" href="/gallery">
            Gallery
          </a>
        </div>
      </footer>
    </main>
  );
}

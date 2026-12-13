"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { LiveShot } from "@/lib/wall";
import { cardStyle, placeCards, type BoardSize, type Placement, type WallLayout } from "./wall-layout";
import "./polaroid-wall.css";

const PROJECTOR_QUERY = "(min-width: 768px) and (min-height: 500px)";
const POLL_MS = 5_000;
const controlClass = "inline-flex min-h-12 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium";
const iconClass = "inline-grid size-11 place-items-center rounded-lg border border-stone-200 bg-white text-stone-700";

type WallEntry = { shot: LiveShot; delay: number | null };

function mergeShots(current: WallEntry[], incoming: LiveShot[]) {
  const unseen = new Map(incoming.map((shot) => [shot.id, shot]));
  const kept: WallEntry[] = [];
  let changed = false;
  for (const entry of current) {
    const shot = unseen.get(entry.shot.id);
    if (!shot) {
      changed = true;
      continue;
    }
    unseen.delete(shot.id);
    const old = entry.shot;
    if (old.url !== shot.url || old.mediaType !== shot.mediaType || old.table !== shot.table) {
      kept.push({ ...entry, shot });
      changed = true;
    } else {
      kept.push(entry);
    }
  }
  if (!changed && unseen.size === 0) return current;
  return [...kept, ...Array.from(unseen.values(), (shot, index) => ({ shot, delay: Math.min(index, 5) * 55 }))];
}

function WallVideo({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const play = useCallback(() => {
    const video = ref.current;
    if (!video) return;
    if (!video.getAttribute("src")) video.src = url;
    video.muted = true;
    void video.play().then(() => setBlocked(false)).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotSupportedError") setUnavailable(true);
      else if (!(error instanceof DOMException && error.name === "AbortError")) setBlocked(true);
    });
  }, [url]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let visible = false;
    const sync = () => {
      if (visible && !document.hidden) play();
      else video.pause();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.15;
      sync();
    }, { threshold: [0, 0.15] });
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [play]);

  return (
    <>
      <video
        aria-label="Wedding video"
        className="absolute inset-0 h-full w-full object-contain"
        loop
        muted
        onError={() => setUnavailable(true)}
        playsInline
        preload="none"
        ref={ref}
      />
      {unavailable ? (
        <p className="absolute inset-0 grid place-items-center bg-stone-100 p-2 text-center text-xs text-stone-600">
          Video unavailable
        </p>
      ) : blocked && (
        <div className="absolute inset-0 grid place-items-center">
          <button className={controlClass} onClick={play} type="button">Play</button>
        </div>
      )}
    </>
  );
}

function WallCard({ entry, position, layer }: { entry: WallEntry; position?: Placement; layer: number }) {
  const { shot, delay } = entry;
  const [photoState, setPhotoState] = useState<"loading" | "ready" | "unavailable">("loading");
  const waitingForPhoto = delay !== null && shot.mediaType === "photo" && photoState === "loading";
  const frame = position?.frame;
  const variant = cardStyle(shot.id);
  const style = {
    "--intro-delay": `${delay ?? 0}ms`,
    "--frame-layer": layer,
    "--frame-angle": `${variant.rotation}deg`,
    "--phone-width": `${variant.width}px`,
    ...(position && frame && {
      "--frame-x": `${frame.x}px`,
      "--frame-y": `${frame.y}px`,
      "--frame-width": `${frame.width}px`,
      "--frame-height": `${frame.height}px`,
      "--intro-x": `${position.introX}px`,
      "--intro-y": `${position.introY}px`,
    }),
  } as CSSProperties;

  return (
    <li
      className={`live-wall-card${waitingForPhoto ? " invisible" : ""}`}
      data-new={delay !== null && !waitingForPhoto ? "" : undefined}
      style={style}
    >
      <figure className="live-polaroid">
        <div className="live-polaroid-window">
          {shot.mediaType === "video" ? (
            <WallVideo url={shot.url} />
          ) : photoState === "unavailable" ? (
            <p className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-stone-600">Photo unavailable</p>
          ) : (
            <img
              alt={`Photo from Table ${shot.table}`}
              className="absolute inset-0 h-full w-full object-contain"
              loading={delay === null ? "lazy" : "eager"}
              onError={() => setPhotoState("unavailable")}
              onLoad={() => setPhotoState("ready")}
              src={shot.url}
            />
          )}
        </div>
      </figure>
    </li>
  );
}

export function PolaroidWall({ initialShots }: { initialShots: LiveShot[] | null }) {
  const [cards, setCards] = useState<WallEntry[]>(() => (initialShots ?? []).map((shot) => ({ shot, delay: null })));
  const [offline, setOffline] = useState(initialShots === null);
  const [fullscreen, setFullscreen] = useState(false);
  const [supportsFullscreen, setSupportsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [boardSize, setBoardSize] = useState<BoardSize | null>(null);
  const [layout, setLayout] = useState<WallLayout | null>(null);
  const screen = useRef<HTMLElement>(null);
  const board = useRef<HTMLUListElement>(null);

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
        setCards((current) => mergeShots(current, shots));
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

  useLayoutEffect(() => {
    const element = board.current;
    if (!element) return;
    const projector = window.matchMedia(PROJECTOR_QUERY);
    const measure = () => {
      const next = projector.matches ? { width: element.clientWidth, height: element.clientHeight } : null;
      setBoardSize((current) => current?.width === next?.width && current?.height === next?.height ? current : next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    projector.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      projector.removeEventListener("change", measure);
    };
  }, []);

  useLayoutEffect(() => {
    setLayout((current) => boardSize ? placeCards(cards.map(({ shot }) => shot.id), boardSize, current) : null);
  }, [boardSize, cards]);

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
    <main className="live-wall flex min-h-dvh w-full flex-col gap-2 px-3 py-2 sm:px-5" ref={screen}>
      <h1 className="sr-only">Live photo wall</h1>
      <p className="sr-only" role="status">
        {offline ? "Reconnecting to the photo wall…" : fullscreenError ? "Fullscreen isn’t available in this browser." : ""}
      </p>
      <nav aria-label="Wall controls" className="flex justify-end gap-2">
        {supportsFullscreen && (
          <button
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            className={iconClass}
            onClick={toggleFullscreen}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            type="button"
          >
            <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24" width="20">
              <path d={fullscreen ? "M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5" : "M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"} />
            </svg>
          </button>
        )}
        <a aria-label="Gallery" className={iconClass} href="/gallery" title="Gallery">
          <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24" width="20">
            <path d="M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z" />
          </svg>
        </a>
      </nav>

      <ul aria-label="Live shots" className="live-wall-board" data-positioned={layout ? "" : undefined} ref={board}>
        {cards.length === 0 && (
          <li className="col-span-full pt-12 text-center text-stone-600">
            <p className="font-serif text-2xl">{offline ? "Checking for shots…" : "Waiting for the first shot"}</p>
            <p className="mt-2 text-sm">New photos and videos appear here as guests send them.</p>
          </li>
        )}
        {cards.map((entry, index) => (
          <WallCard
            entry={entry}
            key={entry.shot.id}
            layer={index + 1}
            position={layout?.placements.get(entry.shot.id)}
          />
        ))}
      </ul>
    </main>
  );
}

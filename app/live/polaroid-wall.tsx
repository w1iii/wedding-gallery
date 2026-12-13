"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { LiveShot } from "@/lib/wall";
import { placeCards, type BoardSize, type Placement, type WallLayout } from "./wall-layout";
import "./polaroid-wall.css";

const PROJECTOR_QUERY = "(min-width: 768px) and (min-height: 500px)";
const POLL_MS = 5_000;
const controlClass = "inline-flex min-h-12 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium";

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
    if (old.url !== shot.url || old.name !== shot.name || old.message !== shot.message ||
        old.mediaType !== shot.mediaType || old.table !== shot.table) {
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
  const style = {
    "--intro-delay": `${delay ?? 0}ms`,
    "--frame-layer": layer,
    ...(position && frame && {
      "--frame-x": `${frame.x}px`,
      "--frame-y": `${frame.y}px`,
      "--frame-width": `${frame.width}px`,
      "--frame-height": `${frame.height}px`,
      "--frame-angle": `${position.rotation}deg`,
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
        <figcaption className="live-polaroid-caption">
          <p className="truncate text-xs font-medium text-[var(--accent)]" title={shot.name ?? undefined}>
            {shot.name ? `${shot.name} · ` : ""}Table {shot.table}
          </p>
          {shot.message && <p className="mt-0.5 line-clamp-2 font-serif text-sm leading-tight" title={shot.message}>{shot.message}</p>}
        </figcaption>
      </figure>
    </li>
  );
}

export function PolaroidWall({ coupleNames, initialShots }: { coupleNames: string; initialShots: LiveShot[] | null }) {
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
    <main className="live-wall flex min-h-dvh w-full flex-col gap-3 px-4 py-4 sm:px-8" ref={screen}>
      <header className="flex flex-wrap items-end justify-between gap-3 px-2">
        <div>
          <p className="text-sm font-medium text-[var(--accent)]">{coupleNames}</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Live Polaroid wall</h1>
          <p className="mt-1 text-sm text-stone-600" role="status">
            {offline ? "Reconnecting to the photo wall…" : fullscreenError ? "Fullscreen isn’t available in this browser." : `${cards.length} ${cards.length === 1 ? "shot" : "shots"}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {supportsFullscreen && (
            <button className={controlClass} onClick={toggleFullscreen} type="button">
              {fullscreen ? "Exit fullscreen" : "Fullscreen"}
            </button>
          )}
          <a className="inline-flex min-h-12 items-center px-2 text-sm font-medium text-[var(--accent)] underline underline-offset-4" href="/gallery">
            Gallery
          </a>
        </div>
      </header>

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

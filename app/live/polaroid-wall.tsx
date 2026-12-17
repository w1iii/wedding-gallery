"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { wedding } from "@/config/wedding";
import type { LiveShot } from "@/lib/wall";
import { WeddingBackdrop } from "../wedding-design";
import { MobileWall } from "./mobile-wall";
import { initialWallFeed, mergeShots, topLayer, type WallEntry } from "./wall-arrivals";
import { cardStyle, moveCard, placeCards, placeMobileCards, slotEntry, type BoardSize, type Placement, type WallLayout } from "./wall-layout";
import "./polaroid-wall.css";

const PROJECTOR_QUERY = "(min-width: 768px) and (min-height: 500px)";
const MOBILE_QUERY = "(width < 768px), (pointer: coarse) and (orientation: landscape) and (height < 600px)";
const POLL_MS = 5_000;
const controlClass = "inline-flex min-h-12 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-ink";
const iconClass = "button-secondary size-11 min-h-11 shrink-0 bg-ivory p-0 shadow-md hover:bg-paper focus-visible:outline-ivory";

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

type SpinPhase = "queued" | "entering";

function WallCard({ entry, position, mobile, stacked, spinPhase, spinOffset, onSpinEnd, onMove, onRaise, onCaptionSize }: {
  entry: WallEntry;
  position?: Placement;
  mobile: boolean;
  stacked: boolean;
  spinPhase?: SpinPhase;
  spinOffset?: number;
  onSpinEnd: (order: number) => void;
  onMove: (id: string, x: number, y: number) => void;
  onRaise: (id: string) => void;
  onCaptionSize: (id: string, message: string, height: number) => void;
}) {
  const { shot, delay, layer, spinOrder } = entry;
  const message = shot.message?.trim();
  const [photoState, setPhotoState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [dragging, setDragging] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const caption = useRef<HTMLElement>(null);
  const grip = useRef<{ pointerId: number; x: number; y: number; startX: number; startY: number } | null>(null);
  const waitingForPhoto = delay !== null && shot.mediaType === "photo" && photoState === "loading";
  const frame = position?.frame;
  const canMove = Boolean(position && !spinPhase && !mobile);
  const hidden = waitingForPhoto || spinPhase === "queued" || (spinPhase === "entering" && photoState === "unavailable");
  const spinning = spinPhase === "entering" && !hidden;
  const edgeIntro = !spinPhase && (mobile || !(position && spinOrder !== undefined)) && delay !== null && !hidden && !introDone;
  const variant = cardStyle(shot.id);
  const style = {
    "--intro-delay": `${delay ?? 0}ms`,
    "--frame-layer": layer,
    "--frame-priority": entry.raised ? 2 : message ? 1 : 0,
    "--frame-angle": `${position?.rotation ?? variant.rotation}deg`,
    "--preferred-width": `${variant.width}px`,
    ...(position && frame && {
      "--frame-x": `${frame.x}px`,
      "--frame-y": `${frame.y}px`,
      "--frame-width": `${frame.width}px`,
      "--frame-height": `${frame.height}px`,
      "--intro-x": `${position.introX}px`,
      "--intro-y": `${position.introY}px`,
    }),
    ...(spinOffset !== undefined && {
      "--spin-offset": `${spinOffset}px`,
    }),
  } as CSSProperties;

  useLayoutEffect(() => {
    const element = caption.current;
    if (!element || !message) return;
    const measure = () => onCaptionSize(shot.id, message, element.offsetHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [message, onCaptionSize, shot.id]);

  useEffect(() => {
    if (spinPhase === "entering" && spinOrder !== undefined && photoState === "unavailable") {
      setIntroDone(true);
      onSpinEnd(spinOrder);
    }
  }, [spinPhase, spinOrder, onSpinEnd, photoState]);

  function grab(event: PointerEvent<HTMLLIElement>) {
    if (!position || !canMove || event.button !== 0 || !event.isPrimary ||
        !(event.target instanceof Element) || !event.target.closest(".live-polaroid") ||
        event.target.closest(".live-polaroid-window, button")) return;

    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = {
      pointerId: event.pointerId,
      x: position.bounds.x,
      y: position.bounds.y,
      startX: event.clientX,
      startY: event.clientY,
    };
    onRaise(shot.id);
    setIntroDone(true);
    setDragging(true);
  }

  function drag(event: PointerEvent<HTMLLIElement>) {
    const start = grip.current;
    if (!canMove || !start || start.pointerId !== event.pointerId) return;
    onMove(shot.id, start.x + event.clientX - start.startX, start.y + event.clientY - start.startY);
  }

  function release(event: PointerEvent<HTMLLIElement>) {
    if (grip.current?.pointerId !== event.pointerId) return;
    grip.current = null;
    setDragging(false);
  }

  function moveByKey(event: KeyboardEvent<HTMLLIElement>) {
    if (stacked && event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      onRaise(shot.id);
      return;
    }
    if (!position || !canMove || event.target !== event.currentTarget) return;
    const step = event.shiftKey ? 32 : 12;
    let { x, y } = position.bounds;
    switch (event.key) {
      case "ArrowUp": y -= step; break;
      case "ArrowDown": y += step; break;
      case "ArrowLeft": x -= step; break;
      case "ArrowRight": x += step; break;
      default: return;
    }
    event.preventDefault();
    onRaise(shot.id);
    setIntroDone(true);
    onMove(shot.id, x, y);
  }

  return (
    <li
      aria-label={canMove ? `Polaroid from Table ${shot.table}. Use arrow keys to move.` :
        stacked ? `Stacked Polaroid from Table ${shot.table}. Press Enter to bring forward.` : undefined}
      className={`live-wall-card${hidden ? " invisible" : ""}`}
      data-dragging={canMove && dragging ? "" : undefined}
      data-new={edgeIntro ? "" : undefined}
      data-raise-shot={stacked ? shot.id : undefined}
      data-spinning={spinning ? "" : undefined}
      onAnimationEnd={(event) => {
        if (event.animationName === "polaroid-arrive" || event.animationName === "polaroid-settle") setIntroDone(true);
        if (event.animationName === "polaroid-spin-to-slot" && spinOrder !== undefined) {
          setIntroDone(true);
          onSpinEnd(spinOrder);
        }
      }}
      onClick={mobile && stacked ? (event) => {
        if (!(event.target instanceof Element && event.target.closest("button"))) onRaise(shot.id);
      } : undefined}
      onFocus={() => { if (canMove) onRaise(shot.id); }}
      onKeyDown={moveByKey}
      onLostPointerCapture={canMove ? release : undefined}
      onPointerCancel={canMove ? release : undefined}
      onPointerDown={canMove ? grab : undefined}
      onPointerMove={canMove ? drag : undefined}
      onPointerUp={canMove ? (event) => { drag(event); release(event); } : undefined}
      style={style}
      tabIndex={canMove || stacked ? 0 : undefined}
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
              draggable={false}
              loading={delay === null ? "lazy" : "eager"}
              onError={() => setPhotoState("unavailable")}
              onLoad={() => setPhotoState("ready")}
              src={shot.url}
            />
          )}
        </div>
        {message && <figcaption className="live-polaroid-caption" ref={caption}>{message}</figcaption>}
      </figure>
    </li>
  );
}

export function PolaroidWall({ initialShots, capacity }: { initialShots: LiveShot[] | null; capacity: number | null }) {
  const [{ cards }, setFeed] = useState(() => initialWallFeed(initialShots ?? []));
  const [offline, setOffline] = useState(initialShots === null);
  const [fullscreen, setFullscreen] = useState(false);
  const [supportsFullscreen, setSupportsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [boardSize, setBoardSize] = useState<BoardSize | null>(null);
  const [layout, setLayout] = useState<WallLayout | null>(null);
  const [mobile, setMobile] = useState(false);
  const [captionSizes, setCaptionSizes] = useState<ReadonlyMap<string, { message: string; height: number }>>(() => new Map());
  const [mobileLayout, setMobileLayout] = useState(() => placeMobileCards(initialShots?.map(({ id }) => id) ?? [], capacity));
  const [lastSpin, setLastSpin] = useState(0);
  const screen = useRef<HTMLElement>(null);
  const board = useRef<HTMLUListElement>(null);
  const positioned = !mobile && boardSize ? layout : null;
  const nextSpin = positioned && cards.find(({ spinOrder, shot }) =>
    spinOrder !== undefined && spinOrder > lastSpin && positioned.placements.has(shot.id));

  const finishSpin = useCallback((order: number) => {
    setLastSpin((current) => Math.max(current, order));
  }, []);

  const raise = useCallback((id: string) => {
    setFeed((current) => {
      const highest = topLayer(current.cards);
      const selected = current.cards.find((card) => card.shot.id === id);
      if (!selected || (selected.raised && selected.layer === highest)) return current;
      return {
        ...current,
        cards: current.cards.map((card) => card === selected ? { ...card, layer: highest + 1, raised: true } : card),
      };
    });
  }, []);

  const move = useCallback((id: string, x: number, y: number) => {
    setLayout((current) => current ? moveCard(current, id, x, y) : null);
  }, []);

  const updateCaptionSize = useCallback((id: string, message: string, height: number) => {
    if (!height) return;
    setCaptionSizes((current) => {
      const saved = current.get(id);
      if (saved?.message === message && saved.height === height) return current;
      return new Map(current).set(id, { message, height });
    });
  }, []);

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
        const spotlight = window.matchMedia(PROJECTOR_QUERY).matches && !window.matchMedia(MOBILE_QUERY).matches;
        setFeed((current) => mergeShots(current, shots, spotlight));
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
    const query = window.matchMedia(MOBILE_QUERY);
    const sync = () => setMobile(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    const element = board.current;
    if (!element || mobile) {
      setBoardSize(null);
      return;
    }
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
  }, [mobile]);

  useLayoutEffect(() => {
    const ids: string[] = [];
    const captions = new Map<string, number>();
    for (const { shot } of cards) {
      ids.push(shot.id);
      const saved = captionSizes.get(shot.id);
      if (saved && saved.message === shot.message?.trim()) captions.set(shot.id, saved.height);
    }
    if (mobile) setMobileLayout((current) => placeMobileCards(ids, capacity, current, captions));
    else if (boardSize) setLayout((current) => placeCards(ids, boardSize, current, captions));
  }, [boardSize, capacity, captionSizes, cards, mobile]);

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

  const stackCounts = new Map<number, number>();
  if (mobile) {
    for (const { stack } of mobileLayout.placements.values()) {
      if (stack !== null) stackCounts.set(stack, (stackCounts.get(stack) ?? 0) + 1);
    }
  }
  const boardContent = (
    <ul
      aria-label="Live shots"
      className="live-wall-board"
      data-positioned={positioned ? "" : undefined}
      ref={mobile ? undefined : board}
      style={{ "--wall-top-layer": topLayer(cards) } as CSSProperties}
    >
      {cards.length === 0 && (
        <li className="col-span-full pt-10 text-center">
          <div className="mx-auto max-w-sm rounded-xl border border-line bg-ivory p-5 text-ink">
            <p className="font-serif text-2xl">{offline ? "Checking for shots…" : "Waiting for the first shot"}</p>
            <p className="mt-2 text-sm text-muted">New photos and videos appear here as guests send them.</p>
          </div>
        </li>
      )}
      {cards.map((entry) => {
        const mobilePosition = mobile ? mobileLayout.placements.get(entry.shot.id) : undefined;
        const position = mobilePosition ?? positioned?.placements.get(entry.shot.id);
        const stack = mobilePosition?.stack ?? null;
        const phase = positioned && entry.spinOrder !== undefined && entry.spinOrder > lastSpin ?
          entry === nextSpin ? "entering" : "queued" : undefined;
        const spinOffset = positioned && position && phase === "entering" ? slotEntry(positioned, position) : undefined;
        return (
          <WallCard
            entry={entry}
            key={entry.shot.id}
            mobile={mobile}
            onMove={move}
            onRaise={raise}
            onCaptionSize={updateCaptionSize}
            onSpinEnd={finishSpin}
            position={position}
            spinOffset={spinOffset}
            spinPhase={phase}
            stacked={stack !== null && stackCounts.get(stack) === 2}
          />
        );
      })}
    </ul>
  );

  return (
    <main
      className="live-wall relative isolate flex min-h-dvh w-full flex-col gap-2 px-3 py-2 text-ivory sm:px-5"
      data-mobile={mobile ? "" : undefined}
      ref={screen}
    >
      <WeddingBackdrop view="live" />
      <p className="sr-only" role="status">
        {offline ? "Reconnecting to the photo wall…" : fullscreenError ? "Fullscreen isn’t available in this browser." : ""}
      </p>
      <header className="live-wall-header mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-3 pt-2 pb-1">
        <div className="wedding-enter min-w-0">
          <p className="live-wall-title font-display text-3xl leading-tight md:text-5xl">{wedding.coupleNames}</p>
          <div className="wedding-label mt-1 flex flex-wrap items-baseline gap-x-2">
            <h1>Live photo wall</h1>
            <time className="inline-flex items-baseline gap-2" dateTime={wedding.date}>
              <span aria-hidden="true">·</span>
              {wedding.dateLabel}
            </time>
          </div>
        </div>
        <nav aria-label="Wall controls" className="flex shrink-0 gap-2">
          {!mobile && supportsFullscreen && (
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
      </header>

      {mobile && cards.length > 0 ? <MobileWall board={mobileLayout}>{boardContent}</MobileWall> : boardContent}
    </main>
  );
}

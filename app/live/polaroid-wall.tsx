"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Swiper as SwiperInstance } from "swiper";
import { A11y, EffectCards } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { wedding } from "@/config/wedding";
import type { LiveShot } from "@/lib/wall";
import { WeddingBackdrop } from "../wedding-design";
import { initialWallFeed, mergeShots, topLayer, type WallEntry } from "./wall-arrivals";
import { cardStyle, centerCard, moveCard, placeCards, type BoardSize, type Placement, type WallLayout } from "./wall-layout";
import "swiper/css";
import "swiper/css/a11y";
import "swiper/css/effect-cards";
import "./polaroid-wall.css";

const PROJECTOR_QUERY = "(min-width: 768px) and (min-height: 500px)";
const MOBILE_QUERY = "(width < 768px), (height < 500px) and (pointer: coarse)";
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

type CenterPhase = "queued" | "entering" | "pinned";

function WallCard({ entry, position, centerPhase, spin, onCenterEnd, onMove, onRaise }: {
  entry: WallEntry;
  position?: Placement;
  centerPhase?: CenterPhase;
  spin?: ReturnType<typeof centerCard>;
  onCenterEnd: (order: number, ready: boolean) => void;
  onMove: (id: string, x: number, y: number) => void;
  onRaise: (id: string) => void;
}) {
  const { shot, delay, layer, centerIntro } = entry;
  const [photoState, setPhotoState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [dragging, setDragging] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const grip = useRef<{ pointerId: number; x: number; y: number; startX: number; startY: number } | null>(null);
  const waitingForPhoto = delay !== null && shot.mediaType === "photo" && photoState === "loading";
  const frame = position?.frame;
  const canMove = Boolean(position && !centerPhase);
  const hidden = waitingForPhoto || centerPhase === "queued" || (centerPhase === "entering" && photoState === "unavailable");
  const intro = centerPhase === "entering" && !hidden ? "center" :
    !centerPhase && !(position && centerIntro !== undefined) && delay !== null && !hidden && !introDone ? "edge" : undefined;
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
    ...(spin && {
      "--spin-x": `${spin.start.x}px`,
      "--spin-y": `${spin.start.y}px`,
      "--curve-x": `${spin.curve.x}px`,
      "--curve-y": `${spin.curve.y}px`,
    }),
  } as CSSProperties;

  useEffect(() => {
    if (centerPhase === "entering" && centerIntro !== undefined && photoState === "unavailable") {
      setIntroDone(true);
      onCenterEnd(centerIntro, false);
    }
  }, [centerPhase, centerIntro, onCenterEnd, photoState]);

  function grab(event: PointerEvent<HTMLLIElement>) {
    if (!position || !canMove || event.button !== 0 || !event.isPrimary ||
        !(event.target instanceof Element) || !event.target.closest(".live-polaroid") ||
        event.target.closest(".live-polaroid-window")) return;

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
      aria-label={canMove ? `Polaroid from Table ${shot.table}. Use arrow keys to move.` : undefined}
      className={`live-wall-card${hidden ? " invisible" : ""}`}
      data-center={centerPhase}
      data-dragging={canMove && dragging ? "" : undefined}
      data-new={intro}
      onAnimationEnd={(event) => {
        if (event.animationName === "polaroid-arrive") setIntroDone(true);
        if (event.animationName === "polaroid-arrive-center" && centerIntro !== undefined) {
          setIntroDone(true);
          onCenterEnd(centerIntro, true);
        }
      }}
      onFocus={() => { if (canMove) onRaise(shot.id); }}
      onKeyDown={moveByKey}
      onLostPointerCapture={release}
      onPointerCancel={release}
      onPointerDown={grab}
      onPointerMove={drag}
      onPointerUp={(event) => { drag(event); release(event); }}
      style={style}
      tabIndex={canMove ? 0 : undefined}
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
      </figure>
    </li>
  );
}

function StackPhoto({ shot, active }: { shot: LiveShot; active: boolean }) {
  const [unavailable, setUnavailable] = useState(false);
  return unavailable ? (
    <p className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-stone-600">Photo unavailable</p>
  ) : (
    <img
      alt={`Photo from Table ${shot.table}`}
      className="absolute inset-0 h-full w-full object-contain select-none"
      draggable={false}
      loading={active ? "eager" : "lazy"}
      onError={() => setUnavailable(true)}
      src={shot.url}
    />
  );
}

function LiveShotStack({ shots }: { shots: LiveShot[] }) {
  const swiper = useRef<SwiperInstance | null>(null);
  const syncedShots = useRef(shots);
  const [selection, setSelection] = useState({ id: shots[0].id, index: 0 });
  const [reduceMotion, setReduceMotion] = useState(true);
  const selectedIndex = shots.findIndex((shot) => shot.id === selection.id);
  const active = selectedIndex >= 0 ? selectedIndex : Math.min(selection.index, shots.length - 1);
  const activeId = shots[active].id;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    // Keep the same shot even if moderation shifted its index. If removed,
    // use the next card at that index, or the last one if there is no next.
    const instance = swiper.current;
    if (instance && instance.activeIndex !== active) instance.slideTo(active, 0, false);
    syncedShots.current = shots;
    if (selection.id !== activeId || selection.index !== active) {
      setSelection({ id: activeId, index: active });
    }
  }, [active, activeId, selection, shots]);

  const buttonClass = "button-secondary min-h-12 bg-ivory px-3 shadow-md hover:bg-paper focus-visible:outline-ivory";

  return (
    <section aria-label="Live shot stack" className="live-mobile-stack">
      <Swiper
        a11y={{ slideLabelMessage: "Shot {{index}} of {{slidesLength}}" }}
        cardsEffect={{ perSlideOffset: 6, perSlideRotate: 2, slideShadows: false }}
        effect="cards"
        followFinger={!reduceMotion}
        modules={[A11y, EffectCards]}
        noSwipingSelector="button"
        onSlideChange={(instance) => {
          // Swiper can also emit during its own slide-list reconciliation.
          if (syncedShots.current !== shots) return;
          const index = instance.activeIndex;
          if (shots[index]) setSelection({ id: shots[index].id, index });
        }}
        onSwiper={(instance) => { swiper.current = instance; }}
        speed={reduceMotion ? 0 : 300}
      >
        {shots.map((shot, index) => (
          <SwiperSlide aria-hidden={index !== active} className="live-mobile-slide" key={shot.id}>
            <figure className="live-polaroid" style={{ "--frame-angle": `${cardStyle(shot.id).rotation}deg` } as CSSProperties}>
              <div className="live-polaroid-window">
                {shot.mediaType === "photo" ? (
                  <StackPhoto active={index === active} key={shot.url} shot={shot} />
                ) : index === active ? (
                  <WallVideo key={shot.url} url={shot.url} />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-sm text-muted">Video</span>
                )}
              </div>
            </figure>
          </SwiperSlide>
        ))}
      </Swiper>
      <div className="relative z-10 mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <button className={`${buttonClass} justify-self-start`} disabled={active === 0} onClick={() => swiper.current?.slidePrev()} type="button">Previous</button>
        <p aria-live="polite" className="rounded-full bg-black/65 px-3 py-1 text-center text-sm whitespace-nowrap tabular-nums">{active + 1} / {shots.length}</p>
        <button className={`${buttonClass} justify-self-end`} disabled={active === shots.length - 1} onClick={() => swiper.current?.slideNext()} type="button">Next</button>
      </div>
      {shots.length > 1 && <p className="mt-2 text-center text-sm">Swipe to see more shots.</p>}
    </section>
  );
}

export function PolaroidWall({ initialShots }: { initialShots: LiveShot[] | null }) {
  const [{ cards }, setFeed] = useState(() => initialWallFeed(initialShots ?? []));
  const [offline, setOffline] = useState(initialShots === null);
  const [fullscreen, setFullscreen] = useState(false);
  const [supportsFullscreen, setSupportsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [boardSize, setBoardSize] = useState<BoardSize | null>(null);
  const [layout, setLayout] = useState<WallLayout | null>(null);
  const [mobile, setMobile] = useState(false);
  const [center, setCenter] = useState<{ pinned: number | undefined; presented: number }>({ pinned: undefined, presented: 0 });
  const screen = useRef<HTMLElement>(null);
  const board = useRef<HTMLUListElement>(null);
  const positioned = boardSize ? layout : null;
  const nextCenter = positioned && cards.find(({ centerIntro, shot }) =>
    centerIntro !== undefined && centerIntro > center.presented && positioned.placements.has(shot.id));
  const shots = useMemo(() => cards.map(({ shot }) => shot), [cards]);

  const finishCenter = useCallback((order: number, ready: boolean) => {
    setCenter((current) => order > current.presented ? {
      pinned: ready ? order : current.pinned,
      presented: order,
    } : current);
  }, []);

  const raise = useCallback((id: string) => {
    setFeed((current) => {
      const highest = topLayer(current.cards);
      const selected = current.cards.find((card) => card.shot.id === id);
      if (!selected || selected.layer === highest) return current;
      return {
        ...current,
        cards: current.cards.map((card) => card === selected ? { ...card, layer: highest + 1 } : card),
      };
    });
  }, []);

  const move = useCallback((id: string, x: number, y: number) => {
    setLayout((current) => current ? moveCard(current, id, x, y) : null);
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
        const spotlight = window.matchMedia(PROJECTOR_QUERY).matches;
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
    if (!element) {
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
    if (boardSize) setLayout((current) => placeCards(cards.map(({ shot }) => shot.id), boardSize, current));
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
    <main className="live-wall relative isolate flex min-h-dvh w-full flex-col gap-2 px-3 py-2 text-ivory sm:px-5" ref={screen}>
      <WeddingBackdrop view="live" />
      <p className="sr-only" role="status">
        {offline ? "Reconnecting to the photo wall…" : fullscreenError ? "Fullscreen isn’t available in this browser." : ""}
      </p>
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-3 pt-2 pb-1">
        <div className="wedding-enter min-w-0">
          <p className="font-display text-3xl leading-tight md:text-5xl">{wedding.coupleNames}</p>
          <div className="wedding-label mt-1 flex flex-wrap items-baseline gap-x-2">
            <h1>Live photo wall</h1>
            <time className="inline-flex items-baseline gap-2" dateTime={wedding.date}>
              <span aria-hidden="true">·</span>
              {wedding.dateLabel}
            </time>
          </div>
        </div>
        <nav aria-label="Wall controls" className="flex shrink-0 gap-2">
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
      </header>

      {mobile && shots.length > 0 ? <LiveShotStack shots={shots} /> : (
        <ul
          aria-label="Live shots"
          className="live-wall-board"
          data-positioned={positioned ? "" : undefined}
          ref={board}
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
            const position = positioned?.placements.get(entry.shot.id);
            const order = entry.centerIntro;
            const phase = boardSize && order !== undefined ?
              entry === nextCenter ? "entering" : order === center.pinned ? "pinned" :
                order > center.presented ? "queued" : undefined : undefined;
            const spin = positioned && position && (phase === "entering" || phase === "pinned") ?
              centerCard(positioned, position) : undefined;
            return (
              <WallCard
                centerPhase={phase}
                entry={entry}
                key={entry.shot.id}
                onCenterEnd={finishCenter}
                onMove={move}
                onRaise={raise}
                position={spin?.position ?? position}
                spin={spin}
              />
            );
          })}
        </ul>
      )}
    </main>
  );
}

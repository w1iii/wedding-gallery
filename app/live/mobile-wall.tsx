import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { boundCamera, center, DEFAULT_SCALE, MAX_SCALE, minimumScale, resizeCamera, zoomCamera, type Camera, type Geometry, type Point } from "./wall-camera";
import type { BoardSize } from "./wall-layout";

const ZOOM_STEP = 1.35;
const TAP_SLOP = 6;
const controlClass = "button-secondary min-h-11 min-w-11 bg-ivory px-2.5 py-1 text-sm hover:bg-paper focus-visible:outline-ivory";

export function MobileWall({ board, onRaise, children }: { board: BoardSize; onRaise: (id: string) => void; children: ReactNode }) {
  const initialCamera = { x: 0, y: 0, scale: DEFAULT_SCALE };
  const [camera, setCamera] = useState(initialCamera);
  const [fit, setFit] = useState({ scale: 0, landscape: false });
  const current = useRef(initialCamera);
  const viewportRef = useRef<HTMLDivElement>(null);
  const geometry = useRef<Geometry | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const tap = useRef<(Point & { id: string; pointerId: number }) | null>(null);

  function commit(next: Camera) {
    const previous = current.current;
    if (next.x === previous.x && next.y === previous.y && next.scale === previous.scale) return;
    current.current = next;
    setCamera(next);
  }

  const { width, height } = board;
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const orientation = window.matchMedia("(orientation: landscape)");

    function measure() {
      if (!element) return;
      const viewport = { width: element.clientWidth, height: element.clientHeight };
      if (!viewport.width || !viewport.height) return;
      const next = { board: { width, height }, viewport, landscape: orientation.matches };
      const previous = geometry.current;
      if (previous && previous.viewport.width === viewport.width && previous.viewport.height === viewport.height &&
          previous.board.width === width && previous.board.height === height && previous.landscape === next.landscape) return;
      // Screen coordinates recorded before rotation cannot be reused after it.
      pointers.current.clear();
      tap.current = null;
      geometry.current = next;
      const scale = minimumScale(next);
      setFit({ scale, landscape: next.landscape });
      commit(previous ? resizeCamera(current.current, previous, next) :
        boundCamera({ ...current.current, scale: Math.max(current.current.scale, scale) }, next));
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    orientation.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      orientation.removeEventListener("change", measure);
    };
  }, [width, height]);

  function zoom(scale: number) {
    const size = geometry.current;
    if (!size) return;
    const anchor = center(size.viewport);
    commit(zoomCamera(current.current, scale, anchor, anchor, size));
  }

  function pan(x: number, y: number) {
    const size = geometry.current;
    if (!size) return;
    const pose = current.current;
    commit(boundCamera({ x: pose.x + x, y: pose.y + y, scale: pose.scale }, size));
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    if (event.button !== 0 || active.size >= 2 ||
        (event.target instanceof Element && event.target.closest("button"))) return;
    const card = active.size === 0 && event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-raise-shot]") : null;
    const id = card?.dataset.raiseShot;
    tap.current = id ? { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY } : null;
    event.currentTarget.setPointerCapture(event.pointerId);
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    const previous = active.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    if (tap.current?.pointerId === event.pointerId) {
      if (Math.hypot(next.x - tap.current.x, next.y - tap.current.y) <= TAP_SLOP) return;
      tap.current = null;
    }
    active.set(event.pointerId, next);
    if (active.size === 1) {
      pan(next.x - previous.x, next.y - previous.y);
      return;
    }

    const other = Array.from(active).find(([id]) => id !== event.pointerId)?.[1];
    const size = geometry.current;
    if (!other || !size) return;
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    const after = Math.hypot(next.x - other.x, next.y - other.y);
    const rect = event.currentTarget.getBoundingClientRect();
    const midpoint = (point: Point) => ({ x: (point.x + other.x) / 2 - rect.left, y: (point.y + other.y) / 2 - rect.top });
    commit(zoomCamera(current.current, current.current.scale * Math.max(1, after) / Math.max(1, before),
      midpoint(previous), midpoint(next), size));
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    const candidate = tap.current;
    if (!candidate || candidate.pointerId !== event.pointerId) return;
    tap.current = null;
    if (event.type === "pointerup" && Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) <= TAP_SLOP) {
      onRaise(candidate.id);
    }
  }

  function showFocusedCard(event: FocusEvent<HTMLDivElement>) {
    if (!event.target.matches("[data-raise-shot]:focus-visible")) return;
    const view = event.currentTarget.getBoundingClientRect();
    const card = event.target.closest(".live-wall-card")?.getBoundingClientRect();
    if (!card) return;
    if (card.left >= view.left && card.right <= view.right && card.top >= view.top && card.bottom <= view.bottom) return;
    pan(view.left + (view.width - card.width) / 2 - card.left, view.top + (view.height - card.height) / 2 - card.top);
  }

  function moveByKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    switch (event.key) {
      case "ArrowLeft": pan(48, 0); break;
      case "ArrowRight": pan(-48, 0); break;
      case "ArrowUp": pan(0, 48); break;
      case "ArrowDown": pan(0, -48); break;
      case "+": case "=": zoom(current.current.scale * ZOOM_STEP); break;
      case "-": zoom(current.current.scale / ZOOM_STEP); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <>
      <div className="live-mobile-tools">
        <p className="live-mobile-hint landscape:sr-only" id="live-mobile-hint">
          Drag to move. Pinch to zoom. Tap a stacked photo to bring it forward.
          <span className="sr-only"> With a keyboard, use arrow keys to move and plus or minus to zoom.</span>
        </p>
        <div aria-label="Photo wall zoom" className="inline-flex shrink-0 items-center gap-1.5" role="group">
          <button aria-label="Zoom out" className={controlClass} disabled={camera.scale <= fit.scale} onClick={() => zoom(current.current.scale / ZOOM_STEP)} type="button">−</button>
          <button aria-label="Zoom in" className={controlClass} disabled={camera.scale >= MAX_SCALE} onClick={() => zoom(current.current.scale * ZOOM_STEP)} type="button">+</button>
          <button aria-label={fit.landscape ? "Fit wall to container" : "Fit whole photo wall"} className={controlClass} onClick={() => zoom(fit.scale)} type="button">Fit</button>
        </div>
      </div>
      <div
        aria-describedby="live-mobile-hint"
        aria-label="Move around the live photo wall"
        className="live-mobile-viewport"
        onFocusCapture={showFocusedCard}
        onKeyDown={moveByKey}
        onLostPointerCapture={end}
        onPointerCancel={end}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        ref={viewportRef}
        role="region"
        tabIndex={0}
      >
        <div className="live-mobile-canvas" style={{
          width,
          height,
          transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
        }}>
          {children}
        </div>
      </div>
    </>
  );
}

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { boundCamera, center, DEFAULT_SCALE, MAX_SCALE, minimumScale, resizeCamera, zoomCamera, type Camera, type Point } from "./wall-camera";
import type { BoardSize } from "./wall-layout";

const ZOOM_STEP = 1.35;
const controlClass = "button-secondary min-h-11 min-w-11 bg-ivory px-2.5 py-1 text-sm hover:bg-paper focus-visible:outline-ivory";

export function MobileWall({ board, children }: { board: BoardSize; children: ReactNode }) {
  const initialCamera = { x: 0, y: 0, scale: DEFAULT_SCALE };
  const [camera, setCamera] = useState(initialCamera);
  const [minZoom, setMinZoom] = useState(0);
  const current = useRef(initialCamera);
  const viewportRef = useRef<HTMLDivElement>(null);
  const geometry = useRef<{ board: BoardSize; viewport: BoardSize } | null>(null);
  const pointers = useRef(new Map<number, Point>());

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

    function measure() {
      if (!element) return;
      const viewport = { width: element.clientWidth, height: element.clientHeight };
      if (!viewport.width || !viewport.height) return;
      const next = { board: { width, height }, viewport };
      const previous = geometry.current;
      if (previous && previous.viewport.width === viewport.width && previous.viewport.height === viewport.height &&
          previous.board.width === width && previous.board.height === height) return;
      // Screen coordinates recorded before rotation cannot be reused after it.
      pointers.current.clear();
      geometry.current = next;
      setMinZoom(minimumScale(next));
      commit(previous ? resizeCamera(current.current, previous, next) : boundCamera(current.current, next));
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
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
    event.currentTarget.setPointerCapture(event.pointerId);
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    const previous = active.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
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
        <p className="live-mobile-hint" id="live-mobile-hint">
          Drag to move. Pinch to zoom.
          <span className="sr-only"> With a keyboard, use arrow keys to move and plus or minus to zoom.</span>
        </p>
        <div aria-label="Photo wall zoom" className="inline-flex shrink-0 items-center gap-1.5" role="group">
          <button aria-label="Zoom out" className={controlClass} disabled={camera.scale <= minZoom} onClick={() => zoom(current.current.scale / ZOOM_STEP)} type="button">−</button>
          <button aria-label="Zoom in" className={controlClass} disabled={camera.scale >= MAX_SCALE} onClick={() => zoom(current.current.scale * ZOOM_STEP)} type="button">+</button>
          <button aria-label="Fit whole photo wall" className={controlClass} onClick={() => zoom(minZoom)} type="button">Fit</button>
        </div>
      </div>
      <div
        aria-describedby="live-mobile-hint"
        aria-label="Move around the live photo wall"
        className="live-mobile-viewport"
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

import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { boundCamera, cameraFromScroll, center, DEFAULT_SCALE, MAX_SCALE, minimumScale, resizeCamera, scrollFromCamera, zoomCamera, type Camera, type Geometry } from "./wall-camera";
import type { BoardSize } from "./wall-layout";

const ZOOM_STEP = 1.35;
const controlClass = "button-secondary min-h-11 min-w-11 bg-ivory px-2.5 py-1 text-sm hover:bg-paper focus-visible:outline-ivory";

export function MobileWall({ board, children }: { board: BoardSize; children: ReactNode }) {
  const [zoomState, setZoomState] = useState({ scale: DEFAULT_SCALE, fit: 0, landscape: false });
  const viewportRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const geometry = useRef<Geometry | null>(null);
  const scale = useRef(DEFAULT_SCALE);

  const applyCamera = useCallback((camera: Camera, size: Geometry) => {
    const viewport = viewportRef.current;
    const surface = surfaceRef.current;
    if (!viewport || !surface) return;

    // Size the scrollable surface to the scaled canvas. Native scrolling does not update React.
    scale.current = camera.scale;
    surface.style.setProperty("--wall-scale", String(camera.scale));
    surface.style.setProperty("--wall-width", `${size.board.width * camera.scale}px`);
    surface.style.setProperty("--wall-height", `${size.board.height * camera.scale}px`);
    const { x, y } = scrollFromCamera(camera);
    viewport.scrollTo(x, y);

    const fit = minimumScale(size);
    const landscape = Boolean(size.landscape);
    setZoomState((current) => current.scale === camera.scale && current.fit === fit && current.landscape === landscape
      ? current : { scale: camera.scale, fit, landscape });
  }, []);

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

      geometry.current = next;
      const camera = previous
        ? resizeCamera(cameraFromScroll({ x: element.scrollLeft, y: element.scrollTop }, scale.current, previous), previous, next)
        : boundCamera({ x: 0, y: 0, scale: Math.max(DEFAULT_SCALE, minimumScale(next)) }, next);
      applyCamera(camera, next);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    orientation.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      orientation.removeEventListener("change", measure);
    };
  }, [applyCamera, width, height]);

  function zoom(target: number) {
    const viewport = viewportRef.current;
    const size = geometry.current;
    if (!viewport || !size) return;
    const anchor = center(size.viewport);
    const camera = cameraFromScroll({ x: viewport.scrollLeft, y: viewport.scrollTop }, scale.current, size);
    applyCamera(zoomCamera(camera, target, anchor, anchor, size), size);
  }

  function zoomByKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case "+": case "=": zoom(scale.current * ZOOM_STEP); break;
      case "-": zoom(scale.current / ZOOM_STEP); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <>
      <div className="live-mobile-tools">
        <p className="live-mobile-hint landscape:sr-only" id="live-mobile-hint">
          Scroll to browse. Use + or − to zoom the wall. Tap a stacked photo to bring it forward.
          <span className="sr-only"> With a keyboard, use arrow keys to scroll.</span>
        </p>
        <div aria-label="Photo wall zoom" className="inline-flex shrink-0 items-center gap-1.5" role="group">
          <button aria-label="Zoom out" className={controlClass} disabled={zoomState.scale <= zoomState.fit} onClick={() => zoom(scale.current / ZOOM_STEP)} type="button">−</button>
          <button aria-label="Zoom in" className={controlClass} disabled={zoomState.scale >= MAX_SCALE} onClick={() => zoom(scale.current * ZOOM_STEP)} type="button">+</button>
          <button aria-label={zoomState.landscape ? "Fit wall to container" : "Fit whole photo wall"} className={controlClass} onClick={() => zoom(zoomState.fit)} type="button">Fit</button>
        </div>
      </div>
      <div
        aria-describedby="live-mobile-hint"
        aria-label="Browse the live photo wall"
        className="live-mobile-viewport"
        onKeyDown={zoomByKey}
        ref={viewportRef}
        role="region"
        tabIndex={0}
      >
        <div className="live-mobile-surface" ref={surfaceRef}>
          <div className="live-mobile-canvas" style={{ width, height }}>
            {children}
          </div>
        </div>
      </div>
    </>
  );
}

import type { BoardSize } from "./wall-layout";

export type Point = { x: number; y: number };
export type Camera = Point & { scale: number };
export const DEFAULT_SCALE = 1;
export const MAX_SCALE = 2.5;

export type Geometry = { board: BoardSize; viewport: BoardSize; landscape?: boolean };

export function minimumScale({ board, viewport, landscape }: Geometry) {
  const widthScale = viewport.width / board.width;
  const heightScale = viewport.height / board.height;
  return landscape
    ? Math.min(MAX_SCALE, Math.max(widthScale, heightScale))
    : Math.min(DEFAULT_SCALE, widthScale, heightScale);
}

function axisOffset(offset: number, viewLength: number, boardLength: number) {
  const remaining = viewLength - boardLength;
  return remaining >= 0 ? remaining / 2 : Math.min(0, Math.max(remaining, offset));
}

export function boundCamera(camera: Camera, { board, viewport }: Geometry): Camera {
  return {
    scale: camera.scale,
    x: axisOffset(camera.x, viewport.width, board.width * camera.scale),
    y: axisOffset(camera.y, viewport.height, board.height * camera.scale),
  };
}

export function cameraFromScroll(scroll: Point, scale: number, geometry: Geometry) {
  return boundCamera({ x: -scroll.x, y: -scroll.y, scale }, geometry);
}

export function scrollFromCamera({ x, y }: Camera): Point {
  return { x: Math.max(0, -x), y: Math.max(0, -y) };
}

export function center({ width, height }: BoardSize): Point {
  return { x: width / 2, y: height / 2 };
}

export function zoomCamera(camera: Camera, scale: number, from: Point, to: Point, geometry: Geometry) {
  scale = Math.min(MAX_SCALE, Math.max(minimumScale(geometry), scale));
  const ratio = scale / camera.scale;
  return boundCamera({
    scale,
    x: to.x - (from.x - camera.x) * ratio,
    y: to.y - (from.y - camera.y) * ratio,
  }, geometry);
}

export function resizeCamera(camera: Camera, previous: Geometry, next: Geometry) {
  const fitted = camera.scale <= minimumScale(previous) + 0.00001;
  return zoomCamera(
    camera, fitted ? minimumScale(next) : camera.scale,
    center(previous.viewport), center(next.viewport), next,
  );
}

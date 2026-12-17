import assert from "node:assert/strict";
import { test } from "node:test";
import { boundCamera, center, MAX_SCALE, minimumScale, resizeCamera, zoomCamera } from "../app/live/wall-camera.ts";
import { placeMobileCards } from "../app/live/wall-layout.ts";

const ids = Array.from({ length: 70 }, (_, index) => `shot-${index}`);

test("mobile scatter keeps all event shots inside the board without covering each other", () => {
  const layout = placeMobileCards(ids, 70);
  assert.equal(layout.placements.size, ids.length);
  const boxes = [...layout.placements.values()].map(({ bounds }) => bounds);
  for (const [i, box] of boxes.entries()) {
    assert.ok(box.x >= 0 && box.x + box.width <= layout.width);
    assert.ok(box.y >= 0 && box.y + box.height <= layout.height);
    for (const other of boxes.slice(i + 1)) {
      assert.ok(box.x + box.width <= other.x || other.x + other.width <= box.x ||
        box.y + box.height <= other.y || other.y + other.height <= box.y);
    }
  }
});

test("live arrivals and moderation leave the board size and existing shots in place", () => {
  const first = placeMobileCards(ids.slice(0, 60), 70);
  const next = placeMobileCards(ids.slice(1), 70, first);
  assert.equal(next.width, first.width);
  assert.equal(next.height, first.height);
  assert.equal(next.placements.has(ids[0]), false);
  assert.equal(next.placements.size, 69);
  for (const id of ids.slice(1, 60)) assert.equal(next.placements.get(id), first.placements.get(id));
});

const board = { width: 1456, height: 1608 };
const portrait = { board, viewport: { width: 351, height: 510 } };
const landscape = { board, viewport: { width: 820, height: 285 } };

test("camera clamps panning on all four edges and zoom between fit and 2.5x", () => {
  const anchor = center(portrait.viewport);
  const camera = { x: 0, y: 0, scale: 1 };
  const near = boundCamera({ x: 9999, y: 9999, scale: 1 }, portrait);
  const far = boundCamera({ x: -9999, y: -9999, scale: 1 }, portrait);
  assert.deepEqual(near, camera);
  assert.deepEqual(far, { x: 351 - board.width, y: 510 - board.height, scale: 1 });
  assert.equal(zoomCamera(camera, 6, anchor, anchor, portrait).scale, MAX_SCALE);
  const fit = zoomCamera(camera, 0.01, anchor, anchor, portrait);
  assert.equal(fit.scale, minimumScale(portrait));
  assert.deepEqual(boundCamera({ ...fit, x: -300, y: 300 }, portrait), fit);
});

test("pinch keeps its board anchor and rotation keeps the viewed area when it fits", () => {
  const camera = { x: -400, y: -420, scale: 1 };
  const from = { x: 170, y: 200 };
  const to = { x: 187, y: 220 };
  const boardPoint = (pose: typeof camera, point: typeof from) =>
    ({ x: (point.x - pose.x) / pose.scale, y: (point.y - pose.y) / pose.scale });
  const zoomed = zoomCamera(camera, 1.5, from, to, portrait);
  assert.deepEqual(boardPoint(zoomed, to), boardPoint(camera, from));
  const rotated = resizeCamera(camera, portrait, landscape);
  assert.equal(rotated.scale, camera.scale);
  assert.deepEqual(boardPoint(rotated, center(landscape.viewport)), boardPoint(camera, center(portrait.viewport)));
  const fit = zoomCamera(camera, 0.01, from, to, portrait);
  assert.equal(resizeCamera(fit, portrait, landscape).scale, minimumScale(landscape));
});

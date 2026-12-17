import assert from "node:assert/strict";
import { test } from "node:test";
import { initialWallFeed, mergeShots } from "../app/live/wall-arrivals.ts";
import { boundCamera, cameraFromScroll, center, MAX_SCALE, minimumScale, resizeCamera, scrollFromCamera, zoomCamera } from "../app/live/wall-camera.ts";
import { placeCards, placeMobileCards } from "../app/live/wall-layout.ts";

const ids = Array.from({ length: 70 }, (_, index) => `shot-${index}`);

test("mobile scatter creates two-card stacks without hiding unrelated shots", () => {
  const layout = placeMobileCards(ids, 70);
  assert.equal(layout.placements.size, ids.length);
  const cards = [...layout.placements.values()];
  const boxes = cards.map(({ bounds }) => bounds);
  let stacks = 0;
  for (const [i, box] of boxes.entries()) {
    assert.ok(box.x >= 0 && box.x + box.width <= layout.width);
    assert.ok(box.y >= 0 && box.y + box.height <= layout.height);
    const { frame, rotation, stack, captionHeight } = cards[i];
    const radians = rotation * Math.PI / 180;
    const sin = Math.sin(radians);
    const cos = Math.cos(radians);
    // The mobile frame uses 6px top/side padding, 14px bottom padding, and a 1px border.
    const mediaHeight = frame.height - 22 - captionHeight;
    const offset = 4 + captionHeight / 2;
    const width = (frame.width - 14) * cos + mediaHeight * Math.abs(sin);
    const height = mediaHeight * cos + (frame.width - 14) * Math.abs(sin);
    const x = frame.x + frame.width / 2 + offset * sin - width / 2;
    const y = frame.y + frame.height / 2 - offset * cos - height / 2;
    const unrelated = boxes.filter((_, index) => index !== i && (stack === null || cards[index].stack !== stack));
    assert.ok(unrelated.every((other) => x + width <= other.x || other.x + other.width <= x ||
      y + height <= other.y || other.y + other.height <= y));
    const paired = cards.filter((other, index) => stack !== null && other.stack === stack && index !== i);
    assert.ok(paired.length <= 1);
    if (paired.length === 1) {
      stacks++;
      const other = paired[0].bounds;
      const overlap = Math.min(box.x + box.width, other.x + other.width) - Math.max(box.x, other.x);
      assert.ok(overlap >= 20 && box.width - overlap >= 72, "stack overlaps but leaves the rear frame reachable");
    }
  }
  assert.ok(stacks >= 10);
});

test("long captions extend mobile and desktop frames without using media space", () => {
  const id = ids[0];
  const captions = new Map([[id, 148]]);
  const oldMobile = placeMobileCards(ids, 70);
  const newMobile = placeMobileCards(ids, 70, oldMobile, captions);
  const mobileFrame = newMobile.placements.get(id)!;
  assert.equal(mobileFrame.frame.height - oldMobile.placements.get(id)!.frame.height, 148);
  assert.ok(newMobile.height > oldMobile.height);
  const nextRow = [...newMobile.placements.values()].find(({ column, row }) => row === 1 && column === mobileFrame.column)!;
  assert.ok(nextRow.bounds.y >= mobileFrame.bounds.y + mobileFrame.bounds.height);

  const size = { width: 1280, height: 650 };
  const oldDesktop = placeCards([id], size, null)!;
  const newDesktop = placeCards([id], size, oldDesktop, captions)!.placements.get(id)!;
  assert.equal(newDesktop.frame.height - oldDesktop.placements.get(id)!.frame.height, 148);
  assert.ok(newDesktop.bounds.y + newDesktop.bounds.height <= size.height);
});

test("a live message edit updates the existing card without queuing an arrival", () => {
  const shot = { id: ids[0], url: "/photo.jpg", table: 1, mediaType: "photo" as const, message: null };
  const initial = initialWallFeed([shot]);
  const updated = mergeShots(initial, [{ ...shot, message: "Congratulations!" }], true);
  assert.equal(updated.cards[0].shot.message, "Congratulations!");
  assert.equal(updated.cards[0].layer, initial.cards[0].layer);
  assert.equal(updated.cards[0].spinOrder, undefined);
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
const landscape = { board, viewport: { width: 820, height: 285 }, landscape: true };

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

test("zoom keeps its board anchor and rotation keeps the viewed area when it fits", () => {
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

test("native scroll offsets round-trip after zoom, including a centered axis", () => {
  const { viewport } = portrait;
  const anchor = center(viewport);
  const scrolled = cameraFromScroll({ x: 480, y: 630 }, 1, portrait);
  assert.deepEqual(scrolled, { x: -480, y: -630, scale: 1 });
  const zoomed = zoomCamera(scrolled, 1.35, anchor, anchor, portrait);
  assert.deepEqual(cameraFromScroll(scrollFromCamera(zoomed), zoomed.scale, portrait), zoomed);
  const fitted = zoomCamera(zoomed, 0, anchor, anchor, portrait);
  assert.ok(fitted.y > 0, "portrait Fit centers the board vertically when width is limiting");
  assert.deepEqual(scrollFromCamera(fitted), { x: 0, y: 0 });
  assert.deepEqual(cameraFromScroll({ x: 0, y: 0 }, fitted.scale, portrait), fitted);
});

test("landscape Fit fills the viewport while leaving offscreen photos reachable", () => {
  const camera = { x: -200, y: -300, scale: 1 };
  const anchor = center(landscape.viewport);
  const fit = zoomCamera(camera, 0, anchor, anchor, landscape);
  assert.equal(fit.scale, landscape.viewport.width / board.width);
  assert.equal(fit.x, 0);
  assert.ok(board.height * fit.scale > landscape.viewport.height);
  const bottom = boundCamera({ ...fit, y: -10000 }, landscape);
  assert.equal(bottom.y + board.height * fit.scale, landscape.viewport.height);
  assert.equal(zoomCamera(fit, 0, anchor, anchor, landscape).scale, fit.scale);
});

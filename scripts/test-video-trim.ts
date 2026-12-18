import assert from "node:assert/strict";
import test from "node:test";
import { clampVideoTrim, maxTrimLength } from "../lib/video-trim.ts";

test("trim a long video to at most 10 seconds at a nonzero start", () => {
  assert.deepEqual(clampVideoTrim(200, { start: 43, length: 200 }), { start: 43, length: 100 });
  assert.equal(maxTrimLength(200, 43), 100);
});

test("keep the selection within the source duration", () => {
  assert.deepEqual(clampVideoTrim(200, { start: 181, length: 100 }), { start: 181, length: 19 });
  assert.deepEqual(clampVideoTrim(200, { start: 204, length: 0 }), { start: 195, length: 5 });
  assert.deepEqual(clampVideoTrim(32, { start: 0, length: 100 }), { start: 0, length: 32 });
});

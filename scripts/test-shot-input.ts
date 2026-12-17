import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseConfirmInput, parseReleaseInput, parseReserveInput, readShotInput, ShotRequestError, type ShotInputParser,
} from "../lib/shot-input.ts";
import { MAX_MEDIA_BYTES } from "../lib/wall.ts";

const credentials = { table: 1, key: "legacy+key/1=" };
const shot = { ...credentials, shotId: "aebd8682-dde3-4910-af64-28d0a53a85d0" };
const reserve = { ...credentials, mediaType: "photo", contentType: "image/jpeg", size: MAX_MEDIA_BYTES };

function request(body: string) {
  return new Request("http://localhost/api/shots", { method: "POST", body });
}

test("malformed requests are rejected before database authorization", async () => {
  async function check<Input>(parse: ShotInputParser<Input>, body: string, code: string) {
    await assert.rejects(
      readShotInput(request(body), parse, async () => assert.fail("Invalid input reached authorization")),
      (error: unknown) => error instanceof ShotRequestError && error.code === code,
    );
  }

  await check(parseReserveInput, "{", "invalid_request");
  await check(parseReserveInput, "[]", "invalid_request");
  await check(parseReserveInput, JSON.stringify({ ...reserve, table: "1" }), "invalid_key");
  await check(parseReserveInput, JSON.stringify({ ...reserve, table: 2_147_483_648 }), "invalid_key");
  await check(parseReserveInput, JSON.stringify({ ...reserve, key: { value: "key" } }), "invalid_key");
  await check(parseReserveInput, JSON.stringify({ ...reserve, size: MAX_MEDIA_BYTES + 1 }), "invalid_size");
  await check(parseReserveInput, JSON.stringify({ ...reserve, contentType: "image/png" }), "invalid_media");
  await check(parseReserveInput, JSON.stringify({ ...reserve, slot: 1 }), "invalid_request");
  await check(parseConfirmInput, JSON.stringify({ ...shot, status: "visible" }), "invalid_request");
  await check(parseConfirmInput, JSON.stringify({ ...shot, name: ["guest"] }), "invalid_text");
  await check(parseConfirmInput, JSON.stringify({ ...shot, message: "x".repeat(141) }), "invalid_text");
  await check(parseConfirmInput, JSON.stringify({ ...shot, message: "\ud800" }), "invalid_text");
  await check(parseReleaseInput, JSON.stringify({ ...shot, shotId: `${shot.shotId}\n` }), "invalid_shot");
  await check(parseReleaseInput, JSON.stringify({ ...shot, message: null }), "invalid_request");
  await check(parseReleaseInput, `${JSON.stringify(shot).slice(0, -1)},"__proto__":{}}`, "invalid_request");
});

test("valid captions keep punctuation and Unicode as data", async () => {
  const name = "Zoë O'Connor";
  const message = "Can’t wait to celebrate! 💍";
  const result = await readShotInput(
    request(JSON.stringify({ ...shot, name, message })),
    parseConfirmInput,
    async (table, key) => {
      assert.deepEqual({ table, key }, credentials);
      return { table };
    },
  );
  assert.deepEqual(result, {
    context: { table: credentials.table },
    input: { shotId: shot.shotId, text: { guest_name: name, message } },
  });
});

test("reservation accepts the size cap and confirmation accepts missing captions", () => {
  assert.deepEqual(parseReserveInput(reserve).input, { mediaType: "photo", contentType: "image/jpeg" });
  assert.deepEqual(parseConfirmInput(shot).input.text, { guest_name: null, message: null });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { measureStorage } from "../lib/storage-usage.ts";

test("bucket usage counts all files across pages and nested folders", async () => {
  const file = (name: string, size: number) => ({ id: name, name, metadata: { size } });
  const entries = {
    "": [
      { id: null, name: "table-1" },
      ...Array.from({ length: 99 }, (_, index) => file(`root-${index}`, 1)),
      file("unlinked.jpg", 10),
    ],
    "table-1": [{ id: null, name: "nested" }, file("visible.jpg", 20), file("hidden.jpg", 30)],
    "table-1/nested": [file("clip.mp4", 40)],
  };

  const usage = await measureStorage(async (prefix, offset, limit) => entries[prefix as keyof typeof entries].slice(offset, offset + limit));
  assert.deepEqual(usage, { files: 103, bytes: 199 });
});

test("bucket usage refuses to undercount files with missing size metadata", async () => {
  await assert.rejects(measureStorage(async () => [{ id: "file", name: "shot.jpg" }]), /missing valid size metadata/);
});

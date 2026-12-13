import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword } from "../src/lib/auth/password.ts";
import {
  concatAssetChunks,
  getContentAssetPublicUrl,
  splitBufferIntoChunks,
} from "../src/lib/content/admin-storage.ts";

test("hashPassword and verifyPassword accept valid password and reject wrong password", async () => {
  const hash = await hashPassword("correct-horse-battery-staple");
  assert.ok(hash.startsWith("pbkdf2_sha256$100000$"));
  assert.equal(await verifyPassword("correct-horse-battery-staple", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
  assert.equal(await verifyPassword("correct-horse-battery-staple", "invalid"), false);
});

test("splitBufferIntoChunks and concatAssetChunks round-trip binary payloads", () => {
  const payload = new Uint8Array(600_000);
  for (let i = 0; i < payload.length; i += 1) {
    payload[i] = i % 251;
  }

  const chunks = splitBufferIntoChunks(payload);
  assert.equal(chunks.length, 2);

  const restored = concatAssetChunks(chunks.map((c) => Array.from(c)));
  assert.deepEqual(restored, payload);
});

test("getContentAssetPublicUrl encodes storage path segments", () => {
  assert.equal(
    getContentAssetPublicUrl("item-1/photo final.png"),
    "/api/assets/item-1/photo%20final.png",
  );
});

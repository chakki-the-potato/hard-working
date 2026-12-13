export const ASSET_CHUNK_SIZE_BYTES = 512 * 1024; // 512KB per D1 blob row

export function getContentAssetPublicUrl(storagePath: string): string {
  const encodedPath = storagePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/api/assets/${encodedPath}`;
}

export function splitBufferIntoChunks(
  bytes: Uint8Array,
): readonly Uint8Array[] {
  if (bytes.byteLength === 0) {
    return [];
  }

  const chunks: Uint8Array[] = [];
  for (
    let offset = 0;
    offset < bytes.byteLength;
    offset += ASSET_CHUNK_SIZE_BYTES
  ) {
    chunks.push(bytes.subarray(offset, offset + ASSET_CHUNK_SIZE_BYTES));
  }
  return chunks;
}

export function concatAssetChunks(
  rawChunks: readonly (ArrayBuffer | Uint8Array | readonly number[])[],
): Uint8Array {
  const arrays = rawChunks.map((chunk) => {
    if (chunk instanceof Uint8Array) {
      return chunk;
    }
    if (chunk instanceof ArrayBuffer) {
      return new Uint8Array(chunk);
    }
    return new Uint8Array(chunk);
  });

  const totalLength = arrays.reduce((sum, arr) => sum + arr.byteLength, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;

  for (const arr of arrays) {
    combined.set(arr, offset);
    offset += arr.byteLength;
  }

  return combined;
}

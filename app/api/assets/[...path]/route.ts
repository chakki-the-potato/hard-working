import { NextResponse } from "next/server";
import { concatAssetChunks } from "@/lib/content/admin-storage";
import { CONTENT_ASSET_BUCKET } from "@/lib/content/admin-asset-validation";
import { getDb } from "@/lib/db/d1";

export const dynamic = "force-dynamic";

type AssetMetaRow = Readonly<{
  id: string;
  mime_type: string | null;
  byte_size: number | null;
}>;

type AssetChunkRow = Readonly<{
  data: ArrayBuffer | Uint8Array | number[];
}>;

type AssetRouteContext = Readonly<{
  params: Promise<{ path?: string[] }>;
}>;

export async function GET(
  _request: Request,
  context: AssetRouteContext,
): Promise<NextResponse> {
  const { path } = await context.params;
  if (!path || path.length === 0) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const storagePath = path.join("/");
  if (
    !storagePath ||
    storagePath.startsWith("/") ||
    storagePath.includes("//") ||
    storagePath.includes("..")
  ) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const db = await getDb();
  const asset = await db
    .prepare(
      `SELECT id, mime_type, byte_size
       FROM content_assets
       WHERE bucket_id = ? AND storage_path = ?
       LIMIT 1`,
    )
    .bind(CONTENT_ASSET_BUCKET, storagePath)
    .first<AssetMetaRow>();

  if (!asset) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const { results: chunkRows } = await db
    .prepare(
      `SELECT data
       FROM content_asset_chunks
       WHERE asset_id = ?
       ORDER BY chunk_index ASC`,
    )
    .bind(asset.id)
    .all<AssetChunkRow>();

  if (!chunkRows || chunkRows.length === 0) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const bytes = concatAssetChunks(chunkRows.map((row) => row.data));
  const body = new Uint8Array(bytes.byteLength);
  body.set(bytes);

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": asset.mime_type ?? "application/octet-stream",
      "Content-Length": String(body.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

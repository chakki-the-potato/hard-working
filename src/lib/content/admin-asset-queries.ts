import type { AdminContentAsset } from "@/lib/content/admin-asset-types";
import { getContentAssetPublicUrl } from "@/lib/content/admin-storage";

type ContentAssetRow = Readonly<{
  id: string;
  bucket_id: string;
  storage_path: string;
  alt_text: string | null;
  mime_type: string | null;
  byte_size: number | null;
  created_at: string;
}>;

function escapeMarkdownAltText(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("]", "\\]");
}

export async function listPostAssets(
  db: D1Database,
  itemId: string,
): Promise<readonly AdminContentAsset[]> {
  const { results: rows } = await db
    .prepare(
      `SELECT id, bucket_id, storage_path, alt_text, mime_type, byte_size, created_at
       FROM content_assets
       WHERE content_item_id = ?
       ORDER BY created_at DESC`,
    )
    .bind(itemId)
    .all<ContentAssetRow>();

  return (rows ?? []).map((row) => {
    const publicUrl = getContentAssetPublicUrl(row.storage_path);
    const altText = row.alt_text ?? "";

    return {
      id: row.id,
      bucketId: row.bucket_id,
      storagePath: row.storage_path,
      altText,
      mimeType: row.mime_type ?? "application/octet-stream",
      byteSize: row.byte_size ?? 0,
      createdAt: row.created_at,
      publicUrl,
      markdown: `![${escapeMarkdownAltText(altText)}](${publicUrl})`,
    };
  });
}

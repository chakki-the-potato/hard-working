"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/require-admin";
import {
  CONTENT_ASSET_BUCKET,
  parseAssetIdentity,
  parseUploadAssetFormData,
} from "@/lib/content/admin-asset-validation";
import { splitBufferIntoChunks } from "@/lib/content/admin-storage";
import type { AdminMutationActionState } from "@/lib/content/admin-types";
import {
  getEditorFormPath,
  getEditorPostPath,
  parseEditorDestination,
} from "@/lib/content/editor-destination";

type ContentItemIdentityRow = Readonly<{
  id: string;
}>;

type ContentAssetIdentityRow = Readonly<{
  id: string;
}>;

export async function uploadAssetAction(
  _previousState: AdminMutationActionState,
  formData: FormData,
): Promise<AdminMutationActionState> {
  const parsed = await parseUploadAssetFormData(formData);
  const destination = parseEditorDestination(formData);

  if (!parsed.ok) {
    return parsed.state;
  }

  if (!destination) {
    return {
      status: "error",
      message: "작성 화면 정보를 확인할 수 없습니다.",
    };
  }

  const { itemId, altText, file, storagePath } = parsed.input;
  const { db, user } = await requireAdminSession(
    getEditorFormPath(destination, itemId),
  );

  const item = await db
    .prepare(
      `SELECT id FROM content_items WHERE id = ? AND kind = 'post' LIMIT 1`,
    )
    .bind(itemId)
    .first<ContentItemIdentityRow>();

  if (!item) {
    return {
      status: "error",
      message: "이미지를 연결할 글을 찾지 못했습니다.",
    };
  }

  try {
    const assetId = crypto.randomUUID();
    const now = new Date().toISOString();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const chunks = splitBufferIntoChunks(bytes);

    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO content_assets (
            id, content_item_id, bucket_id, storage_path,
            alt_text, mime_type, byte_size, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          assetId,
          itemId,
          CONTENT_ASSET_BUCKET,
          storagePath,
          altText || null,
          file.type,
          file.size,
          user.id,
          now,
        ),
      ...chunks.map((chunk, index) =>
        db
          .prepare(
            `INSERT INTO content_asset_chunks (asset_id, chunk_index, data)
             VALUES (?, ?, ?)`,
          )
          .bind(assetId, index, chunk),
      ),
    ];

    await db.batch(statements);
  } catch (error) {
    console.error("D1 content asset upload failed", {
      operation: "upload content asset",
      itemId,
      storagePath,
      mimeType: file.type,
      byteSize: file.size,
      message: error instanceof Error ? error.message : String(error),
    });

    return {
      status: "error",
      message: "이미지를 업로드하지 못했습니다. 파일과 연결 상태를 확인해 주세요.",
    };
  }

  revalidatePath(`/admin/posts/${itemId}`);
  revalidatePath(`/write/${itemId}`);
  redirect(
    `${getEditorPostPath(destination, itemId)}?result=asset-uploaded`,
  );
}

export async function deleteAssetAction(
  _previousState: AdminMutationActionState,
  formData: FormData,
): Promise<AdminMutationActionState> {
  const parsed = parseAssetIdentity(formData);
  const destination = parseEditorDestination(formData);

  if (!parsed.ok) {
    return {
      status: "error",
      message: parsed.message,
    };
  }

  if (!destination) {
    return {
      status: "error",
      message: "작성 화면 정보를 확인할 수 없습니다.",
    };
  }

  const { itemId, assetId } = parsed;
  const { db } = await requireAdminSession(
    getEditorFormPath(destination, itemId),
  );

  const asset = await db
    .prepare(
      `SELECT id FROM content_assets WHERE id = ? AND content_item_id = ? LIMIT 1`,
    )
    .bind(assetId, itemId)
    .first<ContentAssetIdentityRow>();

  if (!asset) {
    return {
      status: "error",
      message: "삭제할 이미지 정보를 찾지 못했습니다.",
    };
  }

  try {
    await db.batch([
      db
        .prepare(`DELETE FROM content_asset_chunks WHERE asset_id = ?`)
        .bind(assetId),
      db
        .prepare(
          `DELETE FROM content_assets WHERE id = ? AND content_item_id = ?`,
        )
        .bind(assetId, itemId),
    ]);
  } catch (error) {
    console.error("D1 content asset delete failed", {
      operation: "delete content asset",
      itemId,
      assetId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "이미지를 삭제하지 못했습니다. 다시 시도해 주세요.",
    };
  }

  revalidatePath(`/admin/posts/${itemId}`);
  revalidatePath(`/write/${itemId}`);
  redirect(`${getEditorPostPath(destination, itemId)}?result=asset-deleted`);
}

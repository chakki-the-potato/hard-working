"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/require-admin";
import type { AdminMutationActionState } from "@/lib/content/admin-types";
import { isUuid } from "@/lib/content/admin-validation";

type PostIdentityRow = Readonly<{
  id: string;
  path: string;
}>;

function getItemId(formData: FormData): string {
  const value = formData.get("itemId");
  return typeof value === "string" ? value.trim() : "";
}

export async function deletePostAction(
  _previousState: AdminMutationActionState,
  formData: FormData,
): Promise<AdminMutationActionState> {
  const itemId = getItemId(formData);

  if (!isUuid(itemId)) {
    return {
      status: "error",
      message: "삭제할 글 정보를 확인할 수 없습니다.",
    };
  }

  const { db } = await requireAdminSession();
  const post = await db
    .prepare(
      `SELECT id, path FROM content_items WHERE id = ? AND kind = 'post' LIMIT 1`,
    )
    .bind(itemId)
    .first<PostIdentityRow>();

  if (!post) {
    return {
      status: "error",
      message: "삭제할 글을 찾지 못했습니다.",
    };
  }

  try {
    // Delete dependent rows explicitly as well (in case PRAGMA foreign_keys is off)
    await db.batch([
      db
        .prepare(
          `DELETE FROM content_asset_chunks
           WHERE asset_id IN (SELECT id FROM content_assets WHERE content_item_id = ?)`,
        )
        .bind(itemId),
      db
        .prepare(`DELETE FROM content_assets WHERE content_item_id = ?`)
        .bind(itemId),
      db
        .prepare(
          `DELETE FROM content_version_tags
           WHERE content_version_id IN (SELECT id FROM content_versions WHERE content_item_id = ?)`,
        )
        .bind(itemId),
      db
        .prepare(
          `DELETE FROM project_version_details
           WHERE content_version_id IN (SELECT id FROM content_versions WHERE content_item_id = ?)`,
        )
        .bind(itemId),
      db
        .prepare(`DELETE FROM content_versions WHERE content_item_id = ?`)
        .bind(itemId),
      db
        .prepare(`DELETE FROM content_redirects WHERE target_item_id = ?`)
        .bind(itemId),
      db
        .prepare(`DELETE FROM content_items WHERE id = ? AND kind = 'post'`)
        .bind(itemId),
    ]);
  } catch (error) {
    console.error("D1 post delete failed", {
      operation: "delete post",
      itemId,
      path: post.path,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "글을 삭제하지 못했습니다. 다시 시도해 주세요.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(post.path);
  redirect("/?result=deleted");
}

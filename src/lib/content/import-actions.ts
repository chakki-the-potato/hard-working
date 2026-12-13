"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { buildContentImportSnapshot } from "@/lib/content/content-snapshot";
import {
  CONTENT_IMPORT_PRODUCTION_LOCK_MESSAGE,
  resolveContentImportEnvironment,
  runContentImportWithPolicy,
} from "@/lib/content/import-policy";
import type {
  ContentImportActionState,
  ContentImportResult,
} from "@/lib/content/migration-types";

type CategoryRow = Readonly<{ id: string; slug: string }>;
type TagRow = Readonly<{ id: string; slug: string; name: string }>;
type ExistingItemRow = Readonly<{ id: string; kind: string; path: string }>;
type ExistingVersionRow = Readonly<{
  id: string;
  content_item_id: string;
  state: "draft" | "published" | "archived";
  revision_number: number;
}>;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function executeImport(dryRun: boolean): Promise<ContentImportResult> {
  const { db, user } = await requireAdminSession();
  const snapshot = await buildContentImportSnapshot();

  if (snapshot.items.length > 500 || snapshot.redirects.length > 1000) {
    throw new Error("Content import exceeds the allowed batch size");
  }

  const [categoriesRes, tagsRes, itemsRes, versionsRes] = await Promise.all([
    db.prepare(`SELECT id, slug FROM categories`).all<CategoryRow>(),
    db.prepare(`SELECT id, slug, name FROM tags`).all<TagRow>(),
    db.prepare(`SELECT id, kind, path FROM content_items`).all<ExistingItemRow>(),
    db
      .prepare(
        `SELECT id, content_item_id, state, revision_number FROM content_versions`,
      )
      .all<ExistingVersionRow>(),
  ]);

  const categoryIdBySlug = new Map(
    (categoriesRes.results ?? []).map((row) => [row.slug, row.id]),
  );
  const tagIdBySlug = new Map(
    (tagsRes.results ?? []).map((row) => [row.slug, row.id]),
  );
  const itemByPath = new Map(
    (itemsRes.results ?? []).map((row) => [row.path, row]),
  );

  const versionsByItemId = new Map<string, ExistingVersionRow[]>();
  for (const version of versionsRes.results ?? []) {
    const list = versionsByItemId.get(version.content_item_id) ?? [];
    list.push(version);
    versionsByItemId.set(version.content_item_id, list);
  }

  let createdItems = 0;
  let updatedItems = 0;
  let createdVersions = 0;
  let updatedVersions = 0;
  let assignedTags = 0;
  let upsertedRedirects = 0;

  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];

  for (const itemPayload of snapshot.items) {
    const normalizedKind = itemPayload.kind;
    const normalizedSlug = itemPayload.slug.trim().toLowerCase();
    const canonicalPath = itemPayload.path.trim();
    const parentPath = emptyToNull(itemPayload.parentPath);
    const normalizedTitle = itemPayload.title.trim();
    const normalizedDescription = emptyToNull(itemPayload.description);
    const normalizedSummary = emptyToNull(itemPayload.summary);
    const normalizedBody = itemPayload.bodyMarkdown ?? "";
    const normalizedVersionLabel = emptyToNull(itemPayload.versionLabel);
    const normalizedDemoUrl = emptyToNull(itemPayload.demoUrl);
    const normalizedRepositoryUrl = emptyToNull(itemPayload.repositoryUrl);
    const normalizedRole = emptyToNull(itemPayload.role);
    const normalizedPeriod = emptyToNull(itemPayload.period);
    const normalizedOutcome = emptyToNull(itemPayload.outcome);
    const normalizedProjectStatus = itemPayload.projectStatus ?? "active";
    const publishedDate = new Date(itemPayload.publishedAt);

    if (
      normalizedKind !== "post" &&
      normalizedKind !== "idea" &&
      normalizedKind !== "project"
    ) {
      throw new Error(`Content kind is invalid: ${canonicalPath}`);
    }
    if (
      !SLUG_PATTERN.test(normalizedSlug) ||
      normalizedSlug.length > 120
    ) {
      throw new Error(`Content slug is invalid: ${canonicalPath}`);
    }
    if (
      !canonicalPath.startsWith("/") ||
      canonicalPath.endsWith("/") ||
      canonicalPath.includes("//") ||
      canonicalPath.length > 500
    ) {
      throw new Error(`Content path is invalid: ${canonicalPath}`);
    }
    if (!normalizedTitle || normalizedTitle.length > 200) {
      throw new Error(`Content title is invalid: ${canonicalPath}`);
    }
    if (Number.isNaN(publishedDate.valueOf())) {
      throw new Error(
        `Published content requires an original publication date: ${canonicalPath}`,
      );
    }

    const originalPublishedAt = publishedDate.toISOString();

    let resolvedCategoryId: string | null = null;
    if (itemPayload.categorySlug) {
      const catId = categoryIdBySlug.get(itemPayload.categorySlug);
      if (!catId) {
        throw new Error(`Content category is invalid: ${canonicalPath}`);
      }
      resolvedCategoryId = catId;
    }

    let resolvedParentItemId: string | null = null;
    if (parentPath) {
      const parentItem = itemByPath.get(parentPath);
      if (!parentItem || parentItem.kind !== "project") {
        throw new Error(
          `Parent project was not found: ${canonicalPath} -> ${parentPath}`,
        );
      }
      resolvedParentItemId = parentItem.id;
    }

    let existingItem = itemByPath.get(canonicalPath);
    let itemId: string;

    if (!existingItem) {
      itemId = crypto.randomUUID();
      existingItem = { id: itemId, kind: normalizedKind, path: canonicalPath };
      itemByPath.set(canonicalPath, existingItem);
      createdItems += 1;

      statements.push(
        db
          .prepare(
            `INSERT INTO content_items (
               id, kind, slug, path, parent_item_id, created_by, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            itemId,
            normalizedKind,
            normalizedSlug,
            canonicalPath,
            resolvedParentItemId,
            user.id,
            originalPublishedAt,
            originalPublishedAt,
          ),
      );
    } else {
      if (existingItem.kind !== normalizedKind) {
        throw new Error(
          `Existing content kind does not match the import: ${canonicalPath}`,
        );
      }
      itemId = existingItem.id;
      updatedItems += 1;

      statements.push(
        db
          .prepare(
            `UPDATE content_items
             SET slug = ?, parent_item_id = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(normalizedSlug, resolvedParentItemId, now, itemId),
      );
    }

    const itemVersions = versionsByItemId.get(itemId) ?? [];
    let maxRevision = itemVersions.reduce(
      (max, row) => Math.max(max, row.revision_number),
      0,
    );

    const existingPublished = itemVersions.find(
      (row) => row.state === "published",
    );
    let publishedVersionId: string;

    if (!existingPublished) {
      maxRevision += 1;
      publishedVersionId = crypto.randomUUID();
      createdVersions += 1;

      statements.push(
        db
          .prepare(
            `INSERT INTO content_versions (
               id, content_item_id, revision_number, state, version_label,
               title, description, summary, body_markdown, category_id,
               demo_url, repository_url, role, period, outcome,
               published_at, created_by, created_at, updated_at
             ) VALUES (?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            publishedVersionId,
            itemId,
            maxRevision,
            normalizedVersionLabel,
            normalizedTitle,
            normalizedDescription,
            normalizedSummary,
            normalizedBody,
            resolvedCategoryId,
            normalizedDemoUrl,
            normalizedRepositoryUrl,
            normalizedRole,
            normalizedPeriod,
            normalizedOutcome,
            originalPublishedAt,
            user.id,
            originalPublishedAt,
            originalPublishedAt,
          ),
      );
    } else {
      publishedVersionId = existingPublished.id;
      updatedVersions += 1;

      statements.push(
        db
          .prepare(
            `UPDATE content_versions
             SET version_label = ?, title = ?, description = ?, summary = ?,
                 body_markdown = ?, category_id = ?, demo_url = ?, repository_url = ?,
                 role = ?, period = ?, outcome = ?, published_at = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(
            normalizedVersionLabel,
            normalizedTitle,
            normalizedDescription,
            normalizedSummary,
            normalizedBody,
            resolvedCategoryId,
            normalizedDemoUrl,
            normalizedRepositoryUrl,
            normalizedRole,
            normalizedPeriod,
            normalizedOutcome,
            originalPublishedAt,
            now,
            publishedVersionId,
          ),
      );
    }

    const existingDraft = itemVersions.find((row) => row.state === "draft");
    let draftVersionId: string;

    if (!existingDraft) {
      maxRevision += 1;
      draftVersionId = crypto.randomUUID();
      createdVersions += 1;

      statements.push(
        db
          .prepare(
            `INSERT INTO content_versions (
               id, content_item_id, revision_number, state, version_label,
               title, description, summary, body_markdown, category_id,
               demo_url, repository_url, role, period, outcome,
               created_by, created_at, updated_at
             ) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            draftVersionId,
            itemId,
            maxRevision,
            normalizedVersionLabel,
            normalizedTitle,
            normalizedDescription,
            normalizedSummary,
            normalizedBody,
            resolvedCategoryId,
            normalizedDemoUrl,
            normalizedRepositoryUrl,
            normalizedRole,
            normalizedPeriod,
            normalizedOutcome,
            user.id,
            originalPublishedAt,
            originalPublishedAt,
          ),
      );
    } else {
      draftVersionId = existingDraft.id;
      updatedVersions += 1;

      statements.push(
        db
          .prepare(
            `UPDATE content_versions
             SET version_label = ?, title = ?, description = ?, summary = ?,
                 body_markdown = ?, category_id = ?, demo_url = ?, repository_url = ?,
                 role = ?, period = ?, outcome = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(
            normalizedVersionLabel,
            normalizedTitle,
            normalizedDescription,
            normalizedSummary,
            normalizedBody,
            resolvedCategoryId,
            normalizedDemoUrl,
            normalizedRepositoryUrl,
            normalizedRole,
            normalizedPeriod,
            normalizedOutcome,
            now,
            draftVersionId,
          ),
      );
    }

    if (normalizedKind === "project") {
      const sortOrder = itemPayload.projectSortOrder ?? 0;
      for (const versionId of [publishedVersionId, draftVersionId]) {
        statements.push(
          db
            .prepare(
              `INSERT INTO project_version_details (content_version_id, status, sort_order)
               VALUES (?, ?, ?)
               ON CONFLICT(content_version_id) DO UPDATE SET
                 status = excluded.status,
                 sort_order = excluded.sort_order`,
            )
            .bind(versionId, normalizedProjectStatus, sortOrder),
        );
      }
    }

    statements.push(
      db
        .prepare(
          `DELETE FROM content_version_tags WHERE content_version_id IN (?, ?)`,
        )
        .bind(publishedVersionId, draftVersionId),
    );

    for (let tagIdx = 0; tagIdx < itemPayload.tags.length; tagIdx += 1) {
      const tag = itemPayload.tags[tagIdx];
      const tagSlug = tag.slug.trim().toLowerCase();
      const tagName = tag.name.trim();
      if (!tagName || !SLUG_PATTERN.test(tagSlug)) {
        throw new Error(`Content tag is invalid: ${canonicalPath}`);
      }

      let tagId = tagIdBySlug.get(tagSlug);
      if (!tagId) {
        tagId = crypto.randomUUID();
        tagIdBySlug.set(tagSlug, tagId);
        statements.push(
          db
            .prepare(
              `INSERT INTO tags (id, slug, name, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(slug) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
            )
            .bind(tagId, tagSlug, tagName, now, now),
        );
      } else {
        statements.push(
          db
            .prepare(`UPDATE tags SET name = ?, updated_at = ? WHERE id = ?`)
            .bind(tagName, now, tagId),
        );
      }

      statements.push(
        db
          .prepare(
            `INSERT INTO content_version_tags (content_version_id, tag_id, sort_order, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(publishedVersionId, tagId, tagIdx, now),
        db
          .prepare(
            `INSERT INTO content_version_tags (content_version_id, tag_id, sort_order, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(draftVersionId, tagId, tagIdx, now),
      );
      assignedTags += 2;
    }
  }

  for (const redirectPayload of snapshot.redirects) {
    const targetItem = itemByPath.get(redirectPayload.targetPath.trim());
    if (!targetItem) {
      throw new Error(
        `Redirect target was not found: ${redirectPayload.sourcePath}`,
      );
    }

    statements.push(
      db
        .prepare(
          `INSERT INTO content_redirects (
             id, source_path, target_item_id, status_code, is_active,
             created_by, created_at, updated_at
           ) VALUES (?, ?, ?, 308, 1, ?, ?, ?)
           ON CONFLICT(source_path) DO UPDATE SET
             target_item_id = excluded.target_item_id,
             status_code = excluded.status_code,
             is_active = excluded.is_active,
             updated_at = excluded.updated_at`,
        )
        .bind(
          crypto.randomUUID(),
          redirectPayload.sourcePath.trim(),
          targetItem.id,
          user.id,
          now,
          now,
        ),
    );
    upsertedRedirects += 1;
  }

  if (!dryRun && statements.length > 0) {
    // Execute in batches of 100 statements to stay well within D1 batch limits
    const BATCH_SIZE = 100;
    for (let i = 0; i < statements.length; i += BATCH_SIZE) {
      await db.batch(statements.slice(i, i + BATCH_SIZE));
    }
  }

  return {
    createdItems,
    updatedItems,
    createdVersions,
    updatedVersions,
    assignedTags,
    upsertedRedirects,
  };
}

export async function runContentImportAction(
  _previousState: ContentImportActionState,
  formData: FormData,
): Promise<ContentImportActionState> {
  const mode = formData.get("mode");

  if (mode !== "dry-run" && mode !== "apply") {
    return {
      status: "error",
      mode: null,
      message: "가져오기 실행 모드가 올바르지 않습니다.",
      result: null,
    };
  }

  try {
    const execution = await runContentImportWithPolicy(
      mode,
      resolveContentImportEnvironment(),
      () => executeImport(mode === "dry-run"),
    );

    if (execution.status === "blocked") {
      return {
        status: "error",
        mode,
        message: CONTENT_IMPORT_PRODUCTION_LOCK_MESSAGE,
        result: null,
      };
    }

    const result = execution.value;

    if (mode === "apply") {
      revalidatePath("/");
      revalidatePath("/admin");
    }

    return {
      status: "success",
      mode,
      message:
        mode === "dry-run"
          ? "dry-run을 완료했으며 데이터베이스 변경은 적용되지 않았습니다."
          : "콘텐츠 가져오기를 완료했습니다.",
      result,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";

    console.error(
      JSON.stringify({
        event: "content_import_failed",
        mode,
        message,
      }),
    );

    return {
      status: "error",
      mode,
      message,
      result: null,
    };
  }
}

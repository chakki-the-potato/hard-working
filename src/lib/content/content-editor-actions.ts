"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/require-admin";
import type {
  ContentEditorActionState,
  ContentEditorValues,
  ContentKind,
} from "@/lib/content/content-editor-types";
import { parseContentEditorFormData } from "@/lib/content/content-editor-validation";

type CategoryRow = Readonly<{
  id: string;
  slug: string;
}>;

type ContentItemRow = Readonly<{
  id: string;
  kind: ContentKind;
  slug: string;
  path: string;
  parent_item_id: string | null;
}>;

type DraftVersionRow = Readonly<{
  id: string;
  revision_number: number;
  hero_asset_id: string | null;
  seo_title: string | null;
  seo_description: string | null;
}>;

type IdeaTreeRow = Readonly<{
  id: string;
  path: string;
}>;

type MaxRevisionRow = Readonly<{
  max_rev: number | null;
}>;

type VersionTagRow = Readonly<{
  tag_id: string;
  sort_order: number;
}>;

class SaveContentConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaveContentConflictError";
  }
}

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function saveContentAction(
  _previousState: ContentEditorActionState,
  formData: FormData,
): Promise<ContentEditorActionState> {
  const parsed = parseContentEditorFormData(formData);

  if (!parsed.ok) {
    return parsed.state;
  }

  const { values, publish } = parsed.input;
  const { db, user } = await requireAdminSession(
    values.itemId ? `/write/${values.itemId}` : "/write",
  );

  try {
    const result = await saveContentInD1(db, user.id, values, publish);

    revalidatePath("/");
    revalidatePath("/search");
    revalidatePath("/ideas");
    revalidatePath("/projects");
    revalidatePath(result.canonicalPath);
    revalidatePath(`/write/${result.itemId}`);

    const resultName = publish ? "published" : "saved";
    const destination = publish
      ? result.canonicalPath
      : `/write/${result.itemId}?result=${resultName}`;
    redirect(destination);
  } catch (error) {
    // Re-throw Next.js redirect sentinel errors
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      typeof (error as { digest?: unknown }).digest === "string" &&
      (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    const isConflict =
      error instanceof SaveContentConflictError ||
      (error instanceof Error &&
        error.message.includes("UNIQUE constraint failed"));

    console.error("D1 content draft save failed", {
      operation: publish ? "publish content" : "save content draft",
      kind: values.kind,
      itemId: values.itemId,
      slug: values.slug,
      message: error instanceof Error ? error.message : String(error),
    });

    return {
      status: "error",
      message: isConflict
        ? "이미 사용 중인 콘텐츠 경로입니다."
        : "콘텐츠를 저장하지 못했습니다. 입력 내용과 연결 상태를 확인해 주세요.",
      fieldErrors: {},
      values,
    };
  }
}

async function saveContentInD1(
  db: D1Database,
  userId: string,
  values: ContentEditorValues,
  publish: boolean,
): Promise<{ itemId: string; canonicalPath: string }> {
  const now = new Date().toISOString();
  const normalizedKind = values.kind;
  const normalizedSlug = values.slug.trim().toLowerCase();
  const normalizedTitle = values.title.trim();
  const normalizedDescription = emptyToNull(values.description);
  const normalizedBody = values.bodyMarkdown ?? "";
  const normalizedSummary =
    values.kind === "project" ? emptyToNull(values.summary) : null;
  const normalizedDemoUrl =
    values.kind === "project" ? emptyToNull(values.demoUrl) : null;
  const normalizedRepositoryUrl =
    values.kind === "project" ? emptyToNull(values.repositoryUrl) : null;
  const normalizedRole =
    values.kind === "project" ? emptyToNull(values.role) : null;
  const normalizedPeriod =
    values.kind === "project" ? emptyToNull(values.period) : null;
  const normalizedOutcome =
    values.kind === "project" ? emptyToNull(values.outcome) : null;
  const normalizedProjectStatus =
    values.kind === "project" ? values.projectStatus : "active";
  const normalizedProjectSortOrder =
    values.kind === "project" ? values.projectSortOrder : 0;
  const parentItemId = values.kind === "idea" ? values.parentItemId : null;

  if (publish && normalizedBody.trim().length === 0) {
    throw new Error("Published content requires a body");
  }
  if (
    publish &&
    normalizedKind === "project" &&
    (!normalizedSummary || normalizedSummary.length === 0)
  ) {
    throw new Error("Published projects require a summary");
  }

  let existingItem: ContentItemRow | null = null;
  if (values.itemId) {
    existingItem = await db
      .prepare(
        `SELECT id, kind, slug, path, parent_item_id
         FROM content_items
         WHERE id = ?
         LIMIT 1`,
      )
      .bind(values.itemId)
      .first<ContentItemRow>();

    if (!existingItem || existingItem.kind !== normalizedKind) {
      throw new Error("Content item was not found");
    }
  }

  let resolvedCategoryId: string | null = null;
  let nextPath: string;

  if (normalizedKind === "post") {
    const category = await db
      .prepare(`SELECT id, slug FROM categories WHERE id = ? LIMIT 1`)
      .bind(values.categoryId)
      .first<CategoryRow>();
    if (!category) {
      throw new Error("A valid post category is required");
    }
    resolvedCategoryId = category.id;
    nextPath = `/posts/${category.slug}/${normalizedSlug}`;
  } else if (normalizedKind === "project") {
    if (values.categoryId) {
      const category = await db
        .prepare(`SELECT id, slug FROM categories WHERE id = ? LIMIT 1`)
        .bind(values.categoryId)
        .first<CategoryRow>();
      if (!category) {
        throw new Error("A valid project category is required");
      }
      resolvedCategoryId = category.id;
    }
    nextPath = `/projects/${normalizedSlug}`;
  } else if (!parentItemId) {
    const category = await db
      .prepare(`SELECT id, slug FROM categories WHERE id = ? LIMIT 1`)
      .bind(values.categoryId)
      .first<CategoryRow>();
    if (!category) {
      throw new Error("A valid idea category is required");
    }
    resolvedCategoryId = category.id;
    nextPath = `/ideas/${category.slug}/${normalizedSlug}`;
  } else {
    if (values.itemId && values.itemId === parentItemId) {
      throw new Error("Idea cannot be its own parent");
    }

    const parentItem = await db
      .prepare(
        `SELECT id, kind, slug, path, parent_item_id
         FROM content_items
         WHERE id = ? AND kind = 'idea'
         LIMIT 1`,
      )
      .bind(parentItemId)
      .first<ContentItemRow>();

    if (!parentItem) {
      throw new Error("Idea parent must be an idea");
    }

    if (values.itemId) {
      const descendantCheck = await db
        .prepare(
          `WITH RECURSIVE idea_descendants(id) AS (
             SELECT id FROM content_items WHERE parent_item_id = ? AND kind = 'idea'
             UNION ALL
             SELECT c.id FROM content_items c
             INNER JOIN idea_descendants d ON c.parent_item_id = d.id
             WHERE c.kind = 'idea'
           )
           SELECT 1 AS found FROM idea_descendants WHERE id = ? LIMIT 1`,
        )
        .bind(values.itemId, parentItemId)
        .first<{ found: number }>();

      if (descendantCheck) {
        throw new Error("Idea parent cannot be a descendant");
      }
    }

    const parentDraft = await db
      .prepare(
        `SELECT category_id
         FROM content_versions
         WHERE content_item_id = ? AND state = 'draft'
         LIMIT 1`,
      )
      .bind(parentItem.id)
      .first<{ category_id: string | null }>();

    if (!parentDraft?.category_id) {
      throw new Error("Idea parent must have a category");
    }

    resolvedCategoryId = parentDraft.category_id;
    nextPath = `${parentItem.path}/${normalizedSlug}`;
  }

  const statements: D1PreparedStatement[] = [];
  let itemId: string;
  let draftVersionId: string;
  let draftHeroAssetId: string | null = null;
  let draftSeoTitle: string | null = null;
  let draftSeoDescription: string | null = null;
  let nextRevisionNumber = 2;
  let draftTags: readonly VersionTagRow[] = [];

  if (!existingItem) {
    const existingConflict = await db
      .prepare(`SELECT id FROM content_items WHERE path = ? LIMIT 1`)
      .bind(nextPath)
      .first<{ id: string }>();

    if (existingConflict) {
      throw new SaveContentConflictError("Content destination path is already in use");
    }

    itemId = crypto.randomUUID();
    draftVersionId = crypto.randomUUID();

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
          nextPath,
          normalizedKind === "idea" ? parentItemId : null,
          userId,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO content_versions (
             id, content_item_id, revision_number, state, title, description, summary,
             body_markdown, category_id, demo_url, repository_url, role, period, outcome,
             created_by, created_at, updated_at
           ) VALUES (?, ?, 1, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          draftVersionId,
          itemId,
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
          userId,
          now,
          now,
        ),
    );
  } else {
    itemId = existingItem.id;
    const previousPath = existingItem.path;

    const draftVersion = await db
      .prepare(
        `SELECT id, revision_number, hero_asset_id, seo_title, seo_description
         FROM content_versions
         WHERE content_item_id = ? AND state = 'draft'
         LIMIT 1`,
      )
      .bind(itemId)
      .first<DraftVersionRow>();

    if (!draftVersion) {
      throw new Error("Content draft was not found");
    }

    draftVersionId = draftVersion.id;
    draftHeroAssetId = draftVersion.hero_asset_id;
    draftSeoTitle = draftVersion.seo_title;
    draftSeoDescription = draftVersion.seo_description;

    if (publish) {
      const [maxRevRow, tagRows] = await Promise.all([
        db
          .prepare(
            `SELECT MAX(revision_number) AS max_rev
             FROM content_versions
             WHERE content_item_id = ?`,
          )
          .bind(itemId)
          .first<MaxRevisionRow>(),
        db
          .prepare(
            `SELECT tag_id, sort_order
             FROM content_version_tags
             WHERE content_version_id = ?
             ORDER BY sort_order ASC`,
          )
          .bind(draftVersionId)
          .all<VersionTagRow>(),
      ]);

      nextRevisionNumber = (maxRevRow?.max_rev ?? draftVersion.revision_number) + 1;
      draftTags = tagRows.results ?? [];
    }

    if (normalizedKind === "idea") {
      const { results: treeRows } = await db
        .prepare(
          `WITH RECURSIVE idea_tree(id, path) AS (
             SELECT id, path FROM content_items WHERE id = ?
             UNION ALL
             SELECT c.id, c.path FROM content_items c
             INNER JOIN idea_tree t ON c.parent_item_id = t.id
             WHERE c.kind = 'idea'
           )
           SELECT id, path FROM idea_tree ORDER BY path ASC`,
        )
        .bind(itemId)
        .all<IdeaTreeRow>();

      const tree = treeRows ?? [{ id: itemId, path: previousPath }];
      const treeIdSet = new Set(tree.map((node) => node.id));

      for (const node of tree) {
        const nodeNextPath = `${nextPath}${node.path.slice(previousPath.length)}`;

        const conflictingItem = await db
          .prepare(`SELECT id FROM content_items WHERE path = ? LIMIT 1`)
          .bind(nodeNextPath)
          .first<{ id: string }>();

        if (conflictingItem && !treeIdSet.has(conflictingItem.id)) {
          throw new SaveContentConflictError("Idea destination path is already in use");
        }

        const conflictingRedirect = await db
          .prepare(
            `SELECT target_item_id FROM content_redirects WHERE source_path = ? LIMIT 1`,
          )
          .bind(nodeNextPath)
          .first<{ target_item_id: string }>();

        if (conflictingRedirect && conflictingRedirect.target_item_id !== node.id) {
          throw new SaveContentConflictError("Idea destination path is already in use");
        }

        if (node.path !== nodeNextPath) {
          const prevRedirect = await db
            .prepare(
              `SELECT target_item_id FROM content_redirects WHERE source_path = ? LIMIT 1`,
            )
            .bind(node.path)
            .first<{ target_item_id: string }>();

          if (prevRedirect && prevRedirect.target_item_id !== node.id) {
            throw new SaveContentConflictError(
              "Previous content path is already used by another redirect",
            );
          }
        }
      }

      // Temporarily shift paths if needed to avoid intra-tree UNIQUE path collisions during updates
      const changedNodes = tree
        .map((node) => ({
          id: node.id,
          oldPath: node.path,
          newPath: `${nextPath}${node.path.slice(previousPath.length)}`,
        }))
        .filter((node) => node.oldPath !== node.newPath);

      for (const node of changedNodes) {
        statements.push(
          db
            .prepare(
              `UPDATE content_items SET path = ?, updated_at = ? WHERE id = ?`,
            )
            .bind(`/__tmp_move_${node.id}`, now, node.id),
        );
      }

      for (const node of changedNodes) {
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
              node.oldPath,
              node.id,
              userId,
              now,
              now,
            ),
          db
            .prepare(
              `UPDATE content_items SET path = ?, updated_at = ? WHERE id = ?`,
            )
            .bind(node.newPath, now, node.id),
        );
      }

      statements.push(
        db
          .prepare(
            `UPDATE content_items
             SET slug = ?, parent_item_id = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(normalizedSlug, parentItemId, now, itemId),
      );

      for (const node of tree) {
        statements.push(
          db
            .prepare(
              `UPDATE content_versions
               SET category_id = ?, updated_at = ?
               WHERE content_item_id = ? AND state IN ('draft', 'published')`,
            )
            .bind(resolvedCategoryId, now, node.id),
        );
      }
    } else {
      const conflictingItem = await db
        .prepare(
          `SELECT id FROM content_items WHERE path = ? AND id <> ? LIMIT 1`,
        )
        .bind(nextPath, itemId)
        .first<{ id: string }>();

      if (conflictingItem) {
        throw new SaveContentConflictError("Content destination path is already in use");
      }

      statements.push(
        db
          .prepare(
            `UPDATE content_items
             SET slug = ?, path = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(normalizedSlug, nextPath, now, itemId),
      );

      if (previousPath !== nextPath) {
        const prevRedirect = await db
          .prepare(
            `SELECT target_item_id FROM content_redirects WHERE source_path = ? LIMIT 1`,
          )
          .bind(previousPath)
          .first<{ target_item_id: string }>();

        if (prevRedirect && prevRedirect.target_item_id !== itemId) {
          throw new SaveContentConflictError(
            "Previous content path is already used by another redirect",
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
              previousPath,
              itemId,
              userId,
              now,
              now,
            ),
        );
      }
    }

    statements.push(
      db
        .prepare(
          `UPDATE content_versions
           SET title = ?, description = ?, summary = ?, body_markdown = ?,
               category_id = ?, demo_url = ?, repository_url = ?,
               role = ?, period = ?, outcome = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(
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
    statements.push(
      db
        .prepare(
          `INSERT INTO project_version_details (content_version_id, status, sort_order)
           VALUES (?, ?, ?)
           ON CONFLICT(content_version_id) DO UPDATE SET
             status = excluded.status,
             sort_order = excluded.sort_order`,
        )
        .bind(
          draftVersionId,
          normalizedProjectStatus,
          normalizedProjectSortOrder,
        ),
    );
  }

  if (publish) {
    const newDraftId = crypto.randomUUID();

    statements.push(
      // 1. Archive existing published version if present
      db
        .prepare(
          `UPDATE content_versions
           SET state = 'archived', archived_at = ?, updated_at = ?
           WHERE content_item_id = ? AND state = 'published'`,
        )
        .bind(now, now, itemId),
      // 2. Promote current draft to published
      db
        .prepare(
          `UPDATE content_versions
           SET state = 'published', published_at = ?, archived_at = NULL, updated_at = ?
           WHERE id = ?`,
        )
        .bind(now, now, draftVersionId),
      // 3. Create next draft revision cloning the published content
      db
        .prepare(
          `INSERT INTO content_versions (
             id, content_item_id, revision_number, state, version_label,
             title, description, summary, body_markdown, category_id,
             hero_asset_id, seo_title, seo_description,
             demo_url, repository_url, role, period, outcome,
             created_by, created_at, updated_at
           ) VALUES (?, ?, ?, 'draft', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          newDraftId,
          itemId,
          nextRevisionNumber,
          normalizedTitle,
          normalizedDescription,
          normalizedSummary,
          normalizedBody,
          resolvedCategoryId,
          draftHeroAssetId,
          draftSeoTitle,
          draftSeoDescription,
          normalizedDemoUrl,
          normalizedRepositoryUrl,
          normalizedRole,
          normalizedPeriod,
          normalizedOutcome,
          userId,
          now,
          now,
        ),
    );

    for (const tag of draftTags) {
      statements.push(
        db
          .prepare(
            `INSERT INTO content_version_tags (content_version_id, tag_id, sort_order, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(newDraftId, tag.tag_id, tag.sort_order, now),
      );
    }

    if (normalizedKind === "project") {
      statements.push(
        db
          .prepare(
            `INSERT INTO project_version_details (content_version_id, status, sort_order)
             VALUES (?, ?, ?)`,
          )
          .bind(newDraftId, normalizedProjectStatus, normalizedProjectSortOrder),
      );
    }
  }

  await db.batch(statements);
  return { itemId, canonicalPath: nextPath };
}

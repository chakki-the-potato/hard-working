import type { CategoryOption } from "@/lib/content/admin-types";
import type {
  ContentEditorValues,
  ContentKind,
} from "@/lib/content/content-editor-types";

type IdeaParentSqlRow = Readonly<{
  id: string;
  path: string;
  title: string;
  category_id: string;
}>;

type ContentItemRow = Readonly<{
  id: string;
  kind: ContentKind;
  slug: string;
  path: string;
  parent_item_id: string | null;
}>;

type ContentDraftRow = Readonly<{
  id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  summary: string | null;
  body_markdown: string;
  demo_url: string | null;
  repository_url: string | null;
  role: string | null;
  period: string | null;
  outcome: string | null;
}>;

type PublishedVersionRow = Readonly<{
  published_at: string;
}>;

type UnpublishedDraftSqlRow = Readonly<{
  item_id: string;
  kind: ContentKind;
  path: string;
  title: string;
  updated_at: string;
}>;

type ProjectDetailRow = Readonly<{
  status: "active" | "paused" | "archived";
  sort_order: number;
}>;

export type ContentEditorOptions = Readonly<{
  categories: readonly CategoryOption[];
  ideaParents: readonly Readonly<{
    id: string;
    title: string;
    path: string;
    categoryId: string;
  }>[];
}>;

export type ContentDraft = Readonly<{
  path: string;
  publishedAt: string | null;
  values: ContentEditorValues;
}>;

export type UnpublishedContentDraft = Readonly<{
  itemId: string;
  kind: ContentKind;
  path: string;
  title: string;
  updatedAt: string;
}>;

export async function listContentEditorOptions(
  db: D1Database,
): Promise<ContentEditorOptions> {
  const [categoriesResult, ideaParentsResult] = await Promise.all([
    db
      .prepare(
        `SELECT id, name, slug
         FROM categories
         ORDER BY sort_order ASC`,
      )
      .all<CategoryOption>(),
    db
      .prepare(
        `SELECT i.id, i.path, v.title, v.category_id
         FROM content_items i
         INNER JOIN content_versions v
           ON v.content_item_id = i.id AND v.state = 'draft'
         WHERE i.kind = 'idea' AND v.category_id IS NOT NULL
         ORDER BY i.path ASC`,
      )
      .all<IdeaParentSqlRow>(),
  ]);

  return {
    categories: categoriesResult.results ?? [],
    ideaParents: (ideaParentsResult.results ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      path: row.path,
      categoryId: row.category_id,
    })),
  };
}

export async function getContentDraft(
  db: D1Database,
  itemId: string,
): Promise<ContentDraft | null> {
  const [item, draft, publishedVersion] = await Promise.all([
    db
      .prepare(
        `SELECT id, kind, slug, path, parent_item_id
         FROM content_items
         WHERE id = ?
         LIMIT 1`,
      )
      .bind(itemId)
      .first<ContentItemRow>(),
    db
      .prepare(
        `SELECT id, category_id, title, description, summary, body_markdown,
                demo_url, repository_url, role, period, outcome
         FROM content_versions
         WHERE content_item_id = ? AND state = 'draft'
         LIMIT 1`,
      )
      .bind(itemId)
      .first<ContentDraftRow>(),
    db
      .prepare(
        `SELECT published_at
         FROM content_versions
         WHERE content_item_id = ? AND state = 'published'
         LIMIT 1`,
      )
      .bind(itemId)
      .first<PublishedVersionRow>(),
  ]);

  if (!item || !draft) {
    return null;
  }

  const commonValues = {
    itemId: item.id,
    slug: item.slug,
    title: draft.title,
    description: draft.description ?? "",
    bodyMarkdown: draft.body_markdown,
  } as const;

  let values: ContentEditorValues;

  if (item.kind === "post") {
    if (!draft.category_id) {
      return null;
    }

    values = {
      ...commonValues,
      kind: "post",
      categoryId: draft.category_id,
    };
  } else if (item.kind === "idea") {
    if (!draft.category_id) {
      return null;
    }

    values = {
      ...commonValues,
      kind: "idea",
      categoryId: draft.category_id,
      parentItemId: item.parent_item_id,
    };
  } else if (item.kind === "project") {
    const detail = await db
      .prepare(
        `SELECT status, sort_order
         FROM project_version_details
         WHERE content_version_id = ?
         LIMIT 1`,
      )
      .bind(draft.id)
      .first<ProjectDetailRow>();

    if (!detail || !draft.summary) {
      return null;
    }

    values = {
      ...commonValues,
      kind: "project",
      categoryId: draft.category_id,
      summary: draft.summary,
      projectStatus: detail.status,
      projectSortOrder: detail.sort_order,
      period: draft.period ?? "",
      role: draft.role ?? "",
      outcome: draft.outcome ?? "",
      demoUrl: draft.demo_url ?? "",
      repositoryUrl: draft.repository_url ?? "",
    };
  } else {
    return null;
  }

  return {
    path: item.path,
    publishedAt: publishedVersion?.published_at ?? null,
    values,
  };
}

export async function listUnpublishedContentDrafts(
  db: D1Database,
): Promise<readonly UnpublishedContentDraft[]> {
  const { results: rows } = await db
    .prepare(
      `SELECT
         i.id AS item_id,
         i.kind,
         i.path,
         v.title,
         v.updated_at
       FROM content_versions v
       INNER JOIN content_items i ON i.id = v.content_item_id
       WHERE v.state = 'draft'
         AND NOT EXISTS (
           SELECT 1
           FROM content_versions pv
           WHERE pv.content_item_id = i.id
             AND pv.state = 'published'
         )
       ORDER BY v.updated_at DESC`,
    )
    .all<UnpublishedDraftSqlRow>();

  return (rows ?? []).map((row) => ({
    itemId: row.item_id,
    kind: row.kind,
    path: row.path,
    title: row.title,
    updatedAt: row.updated_at,
  }));
}

import { cache } from "react";
import type {
  PublicContentItem,
  PublicContentNeighbors,
  PublicContentRedirect,
  PublicContentVersionSummary,
  PublicHomeViewData,
  PublicVersionHistoryPage,
  SearchIndexItem,
  WorksIdeaGroup,
} from "@/lib/content/public-types";
import { getDb } from "@/lib/db/d1";

type PublishedContentSqlRow = Readonly<{
  version_id: string;
  content_item_id: string;
  version_label: string | null;
  title: string;
  description: string | null;
  summary: string | null;
  body_markdown: string;
  demo_url: string | null;
  repository_url: string | null;
  role: string | null;
  period: string | null;
  outcome: string | null;
  published_at: string;
  updated_at: string;
  item_kind: "post" | "idea" | "project";
  item_slug: string;
  item_path: string;
  item_parent_item_id: string | null;
  item_created_at: string;
  category_name: string | null;
  category_slug: string | null;
  project_status: "active" | "archived" | "paused" | null;
  project_sort_order: number | null;
}>;

type VersionTagSqlRow = Readonly<{
  content_version_id: string;
  sort_order: number;
  tag_name: string;
  tag_slug: string;
}>;

type RedirectSqlRow = Readonly<{
  source_path: string;
  status_code: number;
  target_path: string;
}>;

type PublicVersionSqlRow = Readonly<{
  id: string;
  content_item_id: string;
  revision_number: number;
  state: "published" | "archived";
  version_label: string | null;
  title: string;
  published_at: string;
  archived_at: string | null;
}>;

export const listPublishedContent = cache(
  async (): Promise<readonly PublicContentItem[]> => {
    const db = await getDb();

    const [contentResult, tagsResult] = await Promise.all([
      db
        .prepare(
          `SELECT
             v.id AS version_id,
             v.content_item_id,
             v.version_label,
             v.title,
             v.description,
             v.summary,
             v.body_markdown,
             v.demo_url,
             v.repository_url,
             v.role,
             v.period,
             v.outcome,
             v.published_at,
             v.updated_at,
             i.kind AS item_kind,
             i.slug AS item_slug,
             i.path AS item_path,
             i.parent_item_id AS item_parent_item_id,
             i.created_at AS item_created_at,
             c.name AS category_name,
             c.slug AS category_slug,
             p.status AS project_status,
             p.sort_order AS project_sort_order
           FROM content_versions v
           INNER JOIN content_items i ON i.id = v.content_item_id
           LEFT JOIN categories c ON c.id = v.category_id
           LEFT JOIN project_version_details p ON p.content_version_id = v.id
           WHERE v.state = 'published'
           ORDER BY v.published_at DESC`,
        )
        .all<PublishedContentSqlRow>(),
      db
        .prepare(
          `SELECT
             cvt.content_version_id,
             cvt.sort_order,
             t.name AS tag_name,
             t.slug AS tag_slug
           FROM content_version_tags cvt
           INNER JOIN content_versions v ON v.id = cvt.content_version_id
           INNER JOIN tags t ON t.id = cvt.tag_id
           WHERE v.state = 'published'
           ORDER BY cvt.sort_order ASC, t.name ASC`,
        )
        .all<VersionTagSqlRow>(),
    ]);

    const tagsByVersionId = new Map<
      string,
      Array<{ name: string; slug: string }>
    >();

    for (const tagRow of tagsResult.results ?? []) {
      const list = tagsByVersionId.get(tagRow.content_version_id) ?? [];
      list.push({ name: tagRow.tag_name, slug: tagRow.tag_slug });
      tagsByVersionId.set(tagRow.content_version_id, list);
    }

    return (contentResult.results ?? []).map((row) => ({
      id: row.content_item_id,
      versionId: row.version_id,
      kind: row.item_kind,
      slug: row.item_slug,
      path: row.item_path,
      parentItemId: row.item_parent_item_id,
      createdAt: row.item_created_at,
      title: row.title,
      description: row.description,
      summary: row.summary,
      bodyMarkdown: row.body_markdown,
      category:
        row.category_name && row.category_slug
          ? { name: row.category_name, slug: row.category_slug }
          : null,
      tags: tagsByVersionId.get(row.version_id) ?? [],
      versionLabel: row.version_label,
      demoUrl: row.demo_url,
      repositoryUrl: row.repository_url,
      role: row.role,
      period: row.period,
      outcome: row.outcome,
      publishedAt: row.published_at,
      updatedAt: row.updated_at,
      projectStatus: row.project_status ?? null,
      projectSortOrder: row.project_sort_order ?? null,
    }));
  },
);

export async function listPublishedPosts(): Promise<
  readonly PublicContentItem[]
> {
  return (await listPublishedContent()).filter((item) => item.kind === "post");
}

export async function listPublishedIdeas(): Promise<
  readonly PublicContentItem[]
> {
  return (await listPublishedContent())
    .filter((item) => item.kind === "idea")
    .sort(
      (left, right) =>
        new Date(right.publishedAt).valueOf() -
          new Date(left.publishedAt).valueOf() ||
        right.title.localeCompare(left.title, "ko"),
    );
}

export async function listPublishedProjects(): Promise<
  readonly PublicContentItem[]
> {
  return (await listPublishedContent())
    .filter((item) => item.kind === "project")
    .sort(
      (left, right) =>
        (left.projectSortOrder ?? 0) - (right.projectSortOrder ?? 0),
    );
}

export async function getHomeViewData(): Promise<PublicHomeViewData> {
  const items = await listPublishedContent();
  const posts = items.filter((item) => item.kind === "post");
  const ideas = items
    .filter((item) => item.kind === "idea")
    .sort(
      (left, right) =>
        new Date(right.publishedAt).valueOf() -
          new Date(left.publishedAt).valueOf() ||
        right.title.localeCompare(left.title, "ko"),
    );
  const categoryCounts = new Map<string, { label: string; count: number }>();
  const tagCounts = new Map<string, { label: string; count: number }>();

  for (const post of posts) {
    if (post.category) {
      const current = categoryCounts.get(post.category.slug);
      categoryCounts.set(post.category.slug, {
        label: post.category.name,
        count: (current?.count ?? 0) + 1,
      });
    }
    for (const tag of post.tags) {
      const current = tagCounts.get(tag.slug);
      tagCounts.set(tag.slug, {
        label: tag.name,
        count: (current?.count ?? 0) + 1,
      });
    }
  }

  return {
    posts,
    ideas,
    projects: items
      .filter((item) => item.kind === "project")
      .sort(
        (left, right) =>
          (left.projectSortOrder ?? 0) - (right.projectSortOrder ?? 0),
      ),
    categoryStats: [...categoryCounts.entries()]
      .map(([slug, stat]) => ({ slug, ...stat }))
      .sort((left, right) => right.count - left.count),
    tagStats: [...tagCounts.entries()]
      .map(([slug, stat]) => ({ slug, ...stat }))
      .sort(
        (left, right) =>
          right.count - left.count || left.label.localeCompare(right.label),
      ),
    recentActivity: [...posts, ...ideas]
      .sort(
        (left, right) =>
          new Date(right.publishedAt).valueOf() -
          new Date(left.publishedAt).valueOf(),
      )
      .slice(0, 6),
  };
}

export async function listSearchIndex(): Promise<
  readonly SearchIndexItem[]
> {
  return (await listPublishedContent())
    .filter(
      (item) =>
        item.kind === "post" ||
        item.kind === "idea" ||
        item.kind === "project",
    )
    .map((item) => ({
      id: item.path.replace(/^\/posts\//, ""),
      path: item.path,
      title: item.title,
      description: item.description ?? item.summary ?? "",
      category: item.category?.slug ?? "",
      categoryLabel: item.category?.name ?? "",
      tags: item.tags.map((tag) => tag.name),
      pubDate: item.publishedAt,
    }));
}

function formatGroupLabel(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function listWorksIdeaGroups(): Promise<
  readonly WorksIdeaGroup[]
> {
  const worksIdeas = (await listPublishedIdeas()).filter(
    (item) => item.category?.slug === "works",
  );
  const grouped = new Map<string, PublicContentItem[]>();

  for (const item of worksIdeas) {
    const pathSegments = item.path.split("/").filter(Boolean);
    const groupSlug = pathSegments[2] ?? item.slug;
    const groupItems = grouped.get(groupSlug) ?? [];

    groupItems.push(item);
    grouped.set(groupSlug, groupItems);
  }

  return [...grouped.entries()]
    .map(([slug, items]) => {
      const sortedItems = [...items].sort(
        (left, right) =>
          new Date(right.publishedAt).valueOf() -
            new Date(left.publishedAt).valueOf() ||
          new Date(left.createdAt).valueOf() -
            new Date(right.createdAt).valueOf(),
      );

      return {
        slug,
        label: formatGroupLabel(slug),
        items: sortedItems,
        latestPublishedAt: sortedItems[0].publishedAt,
      };
    })
    .sort(
      (left, right) =>
        new Date(right.latestPublishedAt).valueOf() -
          new Date(left.latestPublishedAt).valueOf() ||
        left.label.localeCompare(right.label),
    );
}

export async function getPublishedContentByPath(
  contentPath: string,
): Promise<PublicContentItem | null> {
  return (
    (await listPublishedContent()).find((item) => item.path === contentPath) ??
    null
  );
}

export async function getContentNeighbors(
  current: PublicContentItem,
): Promise<PublicContentNeighbors> {
  const items = (await listPublishedContent())
    .filter((item) => item.kind === current.kind)
    .sort(
      (left, right) =>
        new Date(left.publishedAt).valueOf() -
        new Date(right.publishedAt).valueOf(),
    );
  const currentIndex = items.findIndex((item) => item.id === current.id);

  return {
    previous: currentIndex > 0 ? items[currentIndex - 1] : null,
    next:
      currentIndex >= 0 && currentIndex < items.length - 1
        ? items[currentIndex + 1]
        : null,
    currentNumber: currentIndex >= 0 ? currentIndex + 1 : 0,
  };
}

const listPublicVersionSummaries = cache(
  async (): Promise<readonly PublicContentVersionSummary[]> => {
    const db = await getDb();
    const { results: rows } = await db
      .prepare(
        `SELECT
           id, content_item_id, revision_number, state,
           version_label, title, published_at, archived_at
         FROM content_versions
         WHERE state IN ('published', 'archived')
         ORDER BY revision_number DESC`,
      )
      .all<PublicVersionSqlRow>();

    return (rows ?? []).map((row) => ({
      id: row.id,
      contentItemId: row.content_item_id,
      revisionNumber: row.revision_number,
      state: row.state,
      versionLabel: row.version_label,
      title: row.title,
      publishedAt: row.published_at,
      archivedAt: row.archived_at,
    }));
  },
);

export async function getVersionHistoryPage(
  contentPath: string,
): Promise<PublicVersionHistoryPage | null> {
  const current = await getPublishedContentByPath(contentPath);

  if (!current || current.kind !== "post") {
    return null;
  }

  const versions = (await listPublicVersionSummaries()).filter(
    (version) => version.contentItemId === current.id,
  );

  return {
    current,
    versions,
  };
}

export const listPublicRedirects = cache(
  async (): Promise<readonly PublicContentRedirect[]> => {
    const db = await getDb();
    const { results: rows } = await db
      .prepare(
        `SELECT
           r.source_path,
           r.status_code,
           i.path AS target_path
         FROM content_redirects r
         INNER JOIN content_items i ON i.id = r.target_item_id
         WHERE r.is_active = 1
           AND EXISTS (
             SELECT 1
             FROM content_versions v
             WHERE v.content_item_id = i.id
               AND v.state IN ('published', 'archived')
           )`,
      )
      .all<RedirectSqlRow>();

    return (rows ?? []).map((row) => ({
      sourcePath: row.source_path,
      targetPath: row.target_path,
      statusCode: row.status_code === 301 ? 301 : 308,
    }));
  },
);

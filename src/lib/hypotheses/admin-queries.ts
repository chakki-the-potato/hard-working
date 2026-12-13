import type {
  CategoryOption,
  ContentOption,
  HypothesisActivity,
  HypothesisAdminOptions,
  HypothesisDecision,
  HypothesisDetail,
  HypothesisEvidence,
  HypothesisListItem,
  HypothesisParentRelation,
  HypothesisPublicationJson,
  TagOption,
} from "@/lib/hypotheses/admin-types";
import { buildHypothesisProjection } from "@/lib/hypotheses/projection";

type CategoryRow = Readonly<{ id: string; name: string; slug: string }>;
type TagRow = Readonly<{ id: string; name: string; slug: string }>;
type ContentItemRow = Readonly<{
  id: string;
  kind: "post" | "idea" | "project";
  slug: string;
  path: string;
}>;
type ContentVersionRow = Readonly<{
  content_item_id: string;
  state: "draft" | "published";
  title: string;
  updated_at: string;
}>;
type HypothesisRow = Readonly<{
  id: string;
  slug: string;
  project_item_id: string | null;
  category_id: string;
  parent_hypothesis_id: string | null;
  parent_relation: string | null;
  statement: string;
  rationale: string;
  success_criteria: string;
  measurement_plan: string;
  status: string;
  visibility: string;
  public_summary: string | null;
  confidence_before: number | null;
  started_at: string | null;
  review_due_at: string | null;
  concluded_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}>;
type HypothesisTagRow = Readonly<{ tag_id: string; sort_order: number }>;
type ActivityRow = Readonly<{
  id: string;
  hypothesis_id: string;
  related_content_item_id: string | null;
  activity_type: string;
  title: string;
  description: string;
  started_at: string;
  completed_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}>;
type EvidenceRow = Readonly<{
  id: string;
  activity_id: string;
  evidence_type: string;
  summary: string;
  details_markdown: string;
  source_url: string | null;
  observed_at: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}>;
type DecisionRow = Readonly<{
  id: string;
  hypothesis_id: string;
  verdict: string;
  reasoning: string;
  confidence_after: number | null;
  failure_type: string | null;
  is_current: number;
  decided_at: string;
  created_at: string;
}>;

function toCategoryOption(row: CategoryRow): CategoryOption {
  return { id: row.id, name: row.name, slug: row.slug };
}

function toTagOption(row: TagRow): TagOption {
  return { id: row.id, name: row.name, slug: row.slug };
}

function toContentOptions(
  items: readonly ContentItemRow[],
  versions: readonly ContentVersionRow[],
): readonly ContentOption[] {
  const titleByItem = new Map<string, ContentVersionRow>();
  for (const version of versions) {
    const current = titleByItem.get(version.content_item_id);
    if (
      !current ||
      (current.state === "published" && version.state === "draft") ||
      (current.state === version.state &&
        current.updated_at < version.updated_at)
    ) {
      titleByItem.set(version.content_item_id, version);
    }
  }
  return items.map((item) => ({
    id: item.id,
    kind: item.kind,
    slug: item.slug,
    path: item.path,
    title: titleByItem.get(item.id)?.title ?? item.slug,
  }));
}

async function listContentOptions(
  db: D1Database,
): Promise<readonly ContentOption[]> {
  const [itemsRes, versionsRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, kind, slug, path
         FROM content_items
         WHERE kind IN ('post', 'idea', 'project')`,
      )
      .all<ContentItemRow>(),
    db
      .prepare(
        `SELECT content_item_id, state, title, updated_at
         FROM content_versions
         WHERE state IN ('draft', 'published')`,
      )
      .all<ContentVersionRow>(),
  ]);

  return toContentOptions(itemsRes.results ?? [], versionsRes.results ?? []);
}

export async function listHypothesisAdminOptions(
  db: D1Database,
): Promise<HypothesisAdminOptions> {
  const [categoriesRes, tagsRes, content] = await Promise.all([
    db
      .prepare(`SELECT id, name, slug FROM categories ORDER BY sort_order ASC`)
      .all<CategoryRow>(),
    db
      .prepare(`SELECT id, name, slug FROM tags ORDER BY name ASC`)
      .all<TagRow>(),
    listContentOptions(db),
  ]);

  return {
    categories: (categoriesRes.results ?? []).map(toCategoryOption),
    tags: (tagsRes.results ?? []).map(toTagOption),
    projects: content.filter((item) => item.kind === "project"),
    relatedContent: content,
  };
}

export async function listAdminHypotheses(
  db: D1Database,
): Promise<readonly HypothesisListItem[]> {
  const [hypothesesRes, categoriesRes, content] = await Promise.all([
    db
      .prepare(
        `SELECT id, slug, project_item_id, category_id, statement,
                status, visibility, review_due_at, updated_at
         FROM hypotheses
         ORDER BY updated_at DESC`,
      )
      .all<HypothesisRow>(),
    db.prepare(`SELECT id, name, slug FROM categories`).all<CategoryRow>(),
    listContentOptions(db),
  ]);

  const categoryById = new Map(
    (categoriesRes.results ?? []).map((cat) => [cat.id, toCategoryOption(cat)]),
  );
  const contentById = new Map(content.map((item) => [item.id, item]));

  return (hypothesesRes.results ?? []).flatMap((hypothesis) => {
    const category = categoryById.get(hypothesis.category_id);
    if (!category) return [];
    return [
      {
        id: hypothesis.id,
        slug: hypothesis.slug,
        statement: hypothesis.statement,
        category,
        project: hypothesis.project_item_id
          ? (contentById.get(hypothesis.project_item_id) ?? null)
          : null,
        status: hypothesis.status as HypothesisListItem["status"],
        visibility: hypothesis.visibility as HypothesisListItem["visibility"],
        reviewDueAt: hypothesis.review_due_at,
        updatedAt: hypothesis.updated_at,
      },
    ];
  });
}

function toEvidence(row: EvidenceRow): HypothesisEvidence {
  return {
    id: row.id,
    evidenceType: row.evidence_type as HypothesisEvidence["evidenceType"],
    summary: row.summary,
    detailsMarkdown: row.details_markdown,
    sourceUrl: row.source_url,
    observedAt: row.observed_at,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDecision(row: DecisionRow): HypothesisDecision {
  return {
    id: row.id,
    verdict: row.verdict as HypothesisDecision["verdict"],
    reasoning: row.reasoning,
    confidenceAfter: row.confidence_after,
    failureType: row.failure_type as HypothesisDecision["failureType"],
    isCurrent: row.is_current === 1,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
  };
}

export async function getAdminHypothesisDetail(
  db: D1Database,
  hypothesisId: string,
): Promise<HypothesisDetail | null> {
  const hypothesisResult = await db
    .prepare(
      `SELECT id, slug, project_item_id, category_id, parent_hypothesis_id,
              parent_relation, statement, rationale, success_criteria,
              measurement_plan, status, visibility, public_summary,
              confidence_before, started_at, review_due_at, concluded_at,
              published_at, created_at, updated_at
       FROM hypotheses
       WHERE id = ?
       LIMIT 1`,
    )
    .bind(hypothesisId)
    .first<HypothesisRow>();

  if (!hypothesisResult) {
    return null;
  }

  const [
    categoryRow,
    tagsRes,
    hypothesisTagsRes,
    activitiesRes,
    evidenceRes,
    decisionsRes,
    content,
  ] = await Promise.all([
    db
      .prepare(`SELECT id, name, slug FROM categories WHERE id = ? LIMIT 1`)
      .bind(hypothesisResult.category_id)
      .first<CategoryRow>(),
    db.prepare(`SELECT id, name, slug FROM tags`).all<TagRow>(),
    db
      .prepare(
        `SELECT tag_id, sort_order
         FROM hypothesis_tags
         WHERE hypothesis_id = ?
         ORDER BY sort_order ASC`,
      )
      .bind(hypothesisId)
      .all<HypothesisTagRow>(),
    db
      .prepare(
        `SELECT id, hypothesis_id, related_content_item_id, activity_type,
                title, description, started_at, completed_at, published_at,
                created_at, updated_at
         FROM hypothesis_activities
         WHERE hypothesis_id = ?
         ORDER BY started_at DESC`,
      )
      .bind(hypothesisId)
      .all<ActivityRow>(),
    db
      .prepare(
        `SELECT e.id, e.activity_id, e.evidence_type, e.summary,
                e.details_markdown, e.source_url, e.observed_at, e.published_at,
                e.created_at, e.updated_at
         FROM hypothesis_evidence e
         INNER JOIN hypothesis_activities a ON a.id = e.activity_id
         WHERE a.hypothesis_id = ?
         ORDER BY e.observed_at DESC`,
      )
      .bind(hypothesisId)
      .all<EvidenceRow>(),
    db
      .prepare(
        `SELECT id, hypothesis_id, verdict, reasoning, confidence_after,
                failure_type, is_current, decided_at, created_at
         FROM hypothesis_decisions
         WHERE hypothesis_id = ?
         ORDER BY decided_at DESC`,
      )
      .bind(hypothesisId)
      .all<DecisionRow>(),
    listContentOptions(db),
  ]);

  if (!categoryRow) {
    throw new Error("Hypothesis category is missing");
  }

  const evidenceByActivity = new Map<string, HypothesisEvidence[]>();
  for (const item of evidenceRes.results ?? []) {
    const entries = evidenceByActivity.get(item.activity_id) ?? [];
    entries.push(toEvidence(item));
    evidenceByActivity.set(item.activity_id, entries);
  }

  const tagById = new Map(
    (tagsRes.results ?? []).map((tag) => [tag.id, toTagOption(tag)]),
  );
  const contentById = new Map(content.map((item) => [item.id, item]));

  const mappedActivities: readonly HypothesisActivity[] = (
    activitiesRes.results ?? []
  ).map((activity) => ({
    id: activity.id,
    relatedContent: activity.related_content_item_id
      ? (contentById.get(activity.related_content_item_id) ?? null)
      : null,
    activityType: activity.activity_type as HypothesisActivity["activityType"],
    title: activity.title,
    description: activity.description,
    startedAt: activity.started_at,
    completedAt: activity.completed_at,
    publishedAt: activity.published_at,
    createdAt: activity.created_at,
    updatedAt: activity.updated_at,
    evidence: evidenceByActivity.get(activity.id) ?? [],
  }));

  return {
    id: hypothesisResult.id,
    slug: hypothesisResult.slug,
    project: hypothesisResult.project_item_id
      ? (contentById.get(hypothesisResult.project_item_id) ?? null)
      : null,
    category: toCategoryOption(categoryRow),
    parent:
      hypothesisResult.parent_hypothesis_id && hypothesisResult.parent_relation
        ? {
            id: hypothesisResult.parent_hypothesis_id,
            relation:
              hypothesisResult.parent_relation as HypothesisParentRelation,
          }
        : null,
    statement: hypothesisResult.statement,
    rationale: hypothesisResult.rationale,
    successCriteria: hypothesisResult.success_criteria,
    measurementPlan: hypothesisResult.measurement_plan,
    status: hypothesisResult.status as HypothesisDetail["status"],
    visibility: hypothesisResult.visibility as HypothesisDetail["visibility"],
    publicSummary: hypothesisResult.public_summary,
    confidenceBefore: hypothesisResult.confidence_before,
    startedAt: hypothesisResult.started_at,
    reviewDueAt: hypothesisResult.review_due_at,
    concludedAt: hypothesisResult.concluded_at,
    publishedAt: hypothesisResult.published_at,
    createdAt: hypothesisResult.created_at,
    updatedAt: hypothesisResult.updated_at,
    tags: (hypothesisTagsRes.results ?? []).flatMap((entry) => {
      const tag = tagById.get(entry.tag_id);
      return tag ? [tag] : [];
    }),
    activities: mappedActivities,
    decisions: (decisionsRes.results ?? []).map(toDecision),
  };
}

export async function previewHypothesisPublication(
  db: D1Database,
  hypothesisId: string,
): Promise<HypothesisPublicationJson> {
  const projection = await buildHypothesisProjection(db, hypothesisId, true);
  if (!projection) {
    throw new Error("Hypothesis does not exist");
  }
  return projection as unknown as HypothesisPublicationJson;
}

import type {
  PublicHypothesis,
  PublicHypothesisActivity,
  PublicHypothesisEvidence,
  PublicHypothesisStatus,
  PublicHypothesisVerdict,
} from "@/lib/hypotheses/public-types";

type HypothesisBaseRow = Readonly<{
  id: string;
  slug: string;
  project_item_id: string | null;
  statement: string;
  success_criteria: string;
  measurement_plan: string;
  status: PublicHypothesisStatus;
  public_summary: string | null;
  published_at: string | null;
  updated_at: string;
  category_slug: string;
  category_name: string;
}>;

type TagRow = Readonly<{
  slug: string;
  name: string;
}>;

type ProjectRow = Readonly<{
  slug: string;
  path: string;
  title: string;
}>;

type ActivityRow = Readonly<{
  id: string;
  activity_type: string;
  title: string;
  description: string;
  started_at: string;
  completed_at: string | null;
  published_at: string | null;
  related_kind: "post" | "idea" | "project" | null;
  related_slug: string | null;
  related_path: string | null;
  related_title: string | null;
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
}>;

type DecisionRow = Readonly<{
  verdict: PublicHypothesisVerdict;
  reasoning: string;
  confidence_after: number | null;
  failure_type: string | null;
  decided_at: string;
}>;

type RelationRow = Readonly<{
  parent_relation: string;
  slug: string;
  statement: string;
  status: PublicHypothesisStatus;
  public_summary: string | null;
}>;

export async function buildHypothesisProjection(
  db: D1Database,
  hypothesisId: string,
  includePending: boolean,
): Promise<PublicHypothesis | null> {
  const hypothesis = await db
    .prepare(
      `SELECT
         h.id, h.slug, h.project_item_id, h.statement, h.success_criteria,
         h.measurement_plan, h.status, h.public_summary, h.published_at, h.updated_at,
         c.slug AS category_slug, c.name AS category_name
       FROM hypotheses h
       INNER JOIN categories c ON c.id = h.category_id
       WHERE h.id = ?
       LIMIT 1`,
    )
    .bind(hypothesisId)
    .first<HypothesisBaseRow>();

  if (!hypothesis) {
    return null;
  }

  const activityFilter = includePending ? "" : "AND a.published_at IS NOT NULL";
  const evidenceFilter = includePending ? "" : "AND e.published_at IS NOT NULL";

  const [tagsRes, projectRow, activitiesRes, evidenceRes, decisionRow, relationsRes] =
    await Promise.all([
      db
        .prepare(
          `SELECT t.slug, t.name
           FROM hypothesis_tags ht
           INNER JOIN tags t ON t.id = ht.tag_id
           WHERE ht.hypothesis_id = ?
           ORDER BY ht.sort_order ASC, ht.tag_id ASC`,
        )
        .bind(hypothesisId)
        .all<TagRow>(),
      hypothesis.project_item_id
        ? db
            .prepare(
              `SELECT i.slug, i.path, v.title
               FROM content_items i
               INNER JOIN content_versions v
                 ON v.content_item_id = i.id AND v.state = 'published'
               WHERE i.id = ? AND i.kind = 'project'
               LIMIT 1`,
            )
            .bind(hypothesis.project_item_id)
            .first<ProjectRow>()
        : Promise.resolve(null),
      db
        .prepare(
          `SELECT
             a.id, a.activity_type, a.title, a.description,
             a.started_at, a.completed_at, a.published_at,
             ri.kind AS related_kind,
             ri.slug AS related_slug,
             ri.path AS related_path,
             rv.title AS related_title
           FROM hypothesis_activities a
           LEFT JOIN content_items ri ON ri.id = a.related_content_item_id
           LEFT JOIN content_versions rv
             ON rv.content_item_id = ri.id AND rv.state = 'published'
           WHERE a.hypothesis_id = ? ${activityFilter}
           ORDER BY a.started_at ASC, a.id ASC`,
        )
        .bind(hypothesisId)
        .all<ActivityRow>(),
      db
        .prepare(
          `SELECT
             e.id, e.activity_id, e.evidence_type, e.summary,
             e.details_markdown, e.source_url, e.observed_at, e.published_at
           FROM hypothesis_evidence e
           INNER JOIN hypothesis_activities a ON a.id = e.activity_id
           WHERE a.hypothesis_id = ? ${activityFilter} ${evidenceFilter}
           ORDER BY e.observed_at ASC, e.id ASC`,
        )
        .bind(hypothesisId)
        .all<EvidenceRow>(),
      db
        .prepare(
          `SELECT verdict, reasoning, confidence_after, failure_type, decided_at
           FROM hypothesis_decisions
           WHERE hypothesis_id = ? AND is_current = 1
           LIMIT 1`,
        )
        .bind(hypothesisId)
        .first<DecisionRow>(),
      db
        .prepare(
          `SELECT parent_relation, slug, statement, status, public_summary
           FROM hypotheses
           WHERE parent_hypothesis_id = ? AND visibility = 'public'
           ORDER BY published_at DESC, id DESC`,
        )
        .bind(hypothesisId)
        .all<RelationRow>(),
    ]);

  const evidenceByActivity = new Map<string, PublicHypothesisEvidence[]>();
  for (const row of evidenceRes.results ?? []) {
    const list = evidenceByActivity.get(row.activity_id) ?? [];
    list.push({
      id: row.id,
      evidenceType: row.evidence_type,
      summary: row.summary,
      detailsMarkdown: row.details_markdown,
      sourceUrl: row.source_url,
      observedAt: row.observed_at,
      publishedAt: row.published_at ?? "",
    });
    evidenceByActivity.set(row.activity_id, list);
  }

  const activities: PublicHypothesisActivity[] = (
    activitiesRes.results ?? []
  ).map((row) => ({
    id: row.id,
    activityType: row.activity_type,
    title: row.title,
    description: row.description,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    publishedAt: row.published_at ?? "",
    relatedContent:
      row.related_kind &&
      row.related_slug &&
      row.related_path &&
      row.related_title
        ? {
            kind: row.related_kind,
            slug: row.related_slug,
            path: row.related_path,
            title: row.related_title,
          }
        : null,
    evidence: evidenceByActivity.get(row.id) ?? [],
  }));

  return {
    id: hypothesis.id,
    slug: hypothesis.slug,
    statement: hypothesis.statement,
    successCriteria: hypothesis.success_criteria,
    measurementPlan: hypothesis.measurement_plan,
    status: hypothesis.status,
    publicSummary: hypothesis.public_summary ?? "",
    publishedAt: hypothesis.published_at ?? "",
    updatedAt: hypothesis.updated_at,
    category: {
      slug: hypothesis.category_slug,
      name: hypothesis.category_name,
    },
    tags: tagsRes.results ?? [],
    project: projectRow
      ? {
          slug: projectRow.slug,
          path: projectRow.path,
          title: projectRow.title,
        }
      : null,
    activities,
    decision: decisionRow
      ? {
          verdict: decisionRow.verdict,
          reasoning: decisionRow.reasoning,
          confidenceAfter: decisionRow.confidence_after,
          failureType: decisionRow.failure_type,
          decidedAt: decisionRow.decided_at,
        }
      : null,
    relations: (relationsRes.results ?? []).map((rel) => ({
      relation: rel.parent_relation,
      hypothesis: {
        slug: rel.slug,
        statement: rel.statement,
        status: rel.status,
        publicSummary: rel.public_summary ?? "",
      },
    })),
  };
}

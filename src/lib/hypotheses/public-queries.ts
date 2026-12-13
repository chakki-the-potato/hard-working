import { cache } from "react";
import { getDb } from "@/lib/db/d1";
import { buildHypothesisProjection } from "@/lib/hypotheses/projection";
import type { PublicHypothesis } from "@/lib/hypotheses/public-types";

type IdRow = Readonly<{ id: string }>;

export const listPublicHypotheses = cache(
  async (): Promise<readonly PublicHypothesis[]> => {
    const db = await getDb();
    const { results: rows } = await db
      .prepare(
        `SELECT id
         FROM hypotheses
         WHERE visibility = 'public'
         ORDER BY published_at DESC, id DESC`,
      )
      .all<IdRow>();

    const projections = await Promise.all(
      (rows ?? []).map((row) => buildHypothesisProjection(db, row.id, false)),
    );

    return projections.filter(
      (item): item is PublicHypothesis => item !== null,
    );
  },
);

export const getPublicHypothesisBySlug = cache(
  async (slug: string): Promise<PublicHypothesis | null> => {
    const db = await getDb();
    const row = await db
      .prepare(
        `SELECT id
         FROM hypotheses
         WHERE slug = ? AND visibility = 'public'
         LIMIT 1`,
      )
      .bind(slug)
      .first<IdRow>();

    if (!row) {
      return null;
    }

    return buildHypothesisProjection(db, row.id, false);
  },
);

export const listPublicHypothesesByProject = cache(
  async (projectItemId: string): Promise<readonly PublicHypothesis[]> => {
    const db = await getDb();
    const { results: rows } = await db
      .prepare(
        `SELECT h.id
         FROM hypotheses h
         WHERE h.project_item_id = ?
           AND h.visibility = 'public'
           AND EXISTS (
             SELECT 1
             FROM content_items p
             INNER JOIN content_versions v
               ON v.content_item_id = p.id AND v.state = 'published'
             WHERE p.id = ? AND p.kind = 'project'
           )
         ORDER BY h.published_at DESC, h.id DESC`,
      )
      .bind(projectItemId, projectItemId)
      .all<IdRow>();

    const projections = await Promise.all(
      (rows ?? []).map((row) => buildHypothesisProjection(db, row.id, false)),
    );

    return projections.filter(
      (item): item is PublicHypothesis => item !== null,
    );
  },
);

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/require-admin";
import type {
  HypothesisActivityActionState,
  HypothesisDecisionActionState,
  HypothesisEvidenceActionState,
  HypothesisFormActionState,
  HypothesisPublicationActionState,
} from "@/lib/hypotheses/admin-types";
import {
  parseConcludeHypothesisFormData,
  parseCorrectHypothesisDecisionFormData,
  parseCreateHypothesisActivityFormData,
  parseCreateHypothesisEvidenceFormData,
  parseCreateHypothesisFormData,
  parseHypothesisPublicationIntentFormData,
  parseUpdateHypothesisActivityFormData,
  parseUpdateHypothesisEvidenceFormData,
  parseUpdateHypothesisFormData,
} from "@/lib/hypotheses/admin-validation";
import {
  getHypothesisWriterPath,
  getHypothesisWriterResultPath,
} from "@/lib/hypotheses/writer-path";

type ExistingHypothesisRow = Readonly<{
  id: string;
  slug: string;
  status: string;
  visibility: string;
  public_summary: string | null;
  started_at: string | null;
  concluded_at: string | null;
  published_at: string | null;
}>;

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isValidStatusTransition(fromStatus: string, toStatus: string): boolean {
  if (fromStatus === toStatus) return true;
  if (fromStatus === "draft") {
    return toStatus === "planned" || toStatus === "running" || toStatus === "abandoned";
  }
  if (fromStatus === "planned") {
    return toStatus === "running" || toStatus === "abandoned";
  }
  if (fromStatus === "running") {
    return toStatus === "concluded" || toStatus === "abandoned";
  }
  return false;
}

function revalidateHypothesisPaths(hypothesisId: string): void {
  revalidatePath("/");
  revalidatePath("/hypotheses");
  revalidatePath(getHypothesisWriterPath(hypothesisId));
}

export async function createHypothesisAction(
  _previousState: HypothesisFormActionState,
  formData: FormData,
): Promise<HypothesisFormActionState> {
  const parsed = parseCreateHypothesisFormData(formData);
  if (!parsed.ok) return parsed.state;

  const { db, user } = await requireAdminSession(getHypothesisWriterPath());
  const {
    values,
    projectItemId,
    categoryId,
    parentHypothesisId,
    parentRelation,
    status,
    confidenceBefore,
    reviewDueAt,
    tagIds,
  } = parsed.input;

  if (status !== "draft" && status !== "planned" && status !== "running") {
    return {
      status: "error",
      message: "새 가설의 초기 상태가 올바르지 않습니다.",
      fieldErrors: {},
      values,
    };
  }

  const hypothesisId = crypto.randomUUID();
  const now = new Date().toISOString();
  const startedAt = status === "running" ? now : null;
  const uniqueTagIds = [...new Set(tagIds)];

  try {
    if (projectItemId) {
      const project = await db
        .prepare(
          `SELECT id FROM content_items WHERE id = ? AND kind = 'project' LIMIT 1`,
        )
        .bind(projectItemId)
        .first<{ id: string }>();
      if (!project) {
        throw new Error("Hypothesis project must reference a project content item");
      }
    }

    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO hypotheses (
             id, slug, project_item_id, category_id, parent_hypothesis_id,
             parent_relation, statement, rationale, success_criteria,
             measurement_plan, status, visibility, confidence_before,
             started_at, review_due_at, created_by, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'private', ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          hypothesisId,
          values.slug.trim(),
          projectItemId,
          categoryId,
          parentHypothesisId,
          parentRelation,
          values.statement.trim(),
          (values.rationale ?? "").trim(),
          values.successCriteria.trim(),
          (values.measurementPlan ?? "").trim(),
          status,
          confidenceBefore,
          startedAt,
          reviewDueAt,
          user.id,
          now,
          now,
        ),
      ...uniqueTagIds.map((tagId, idx) =>
        db
          .prepare(
            `INSERT INTO hypothesis_tags (hypothesis_id, tag_id, sort_order, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(hypothesisId, tagId, idx, now),
      ),
    ];

    await db.batch(statements);
  } catch (error) {
    console.error("D1 hypothesis creation failed", {
      operation: "create hypothesis",
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "가설을 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values,
    };
  }

  revalidateHypothesisPaths(hypothesisId);
  redirect(getHypothesisWriterResultPath(hypothesisId, "created"));
}

export async function updateHypothesisAction(
  _previousState: HypothesisFormActionState,
  formData: FormData,
): Promise<HypothesisFormActionState> {
  const parsed = parseUpdateHypothesisFormData(formData);
  if (!parsed.ok) return parsed.state;

  const hypothesisId = parsed.input.hypothesisId;
  if (!hypothesisId) {
    return {
      status: "error",
      message: "가설 정보를 확인할 수 없습니다.",
      fieldErrors: { hypothesisId: "가설 정보를 확인할 수 없습니다." },
      values: parsed.input.values,
    };
  }

  const { db } = await requireAdminSession(getHypothesisWriterPath(hypothesisId));
  const {
    values,
    projectItemId,
    categoryId,
    status,
    confidenceBefore,
    startedAt,
    reviewDueAt,
    tagIds,
  } = parsed.input;

  try {
    const existing = await db
      .prepare(
        `SELECT id, slug, status, visibility, public_summary, started_at, concluded_at, published_at
         FROM hypotheses
         WHERE id = ?
         LIMIT 1`,
      )
      .bind(hypothesisId)
      .first<ExistingHypothesisRow>();

    if (!existing) {
      throw new Error("Hypothesis does not exist");
    }

    const nextSlug = values.slug.trim();
    if (existing.published_at && nextSlug !== existing.slug) {
      throw new Error("Published hypothesis slug is immutable");
    }

    if (status === "concluded" && existing.status !== "concluded") {
      throw new Error("Use conclude_hypothesis to conclude a hypothesis");
    }

    if (!isValidStatusTransition(existing.status, status)) {
      throw new Error("Invalid hypothesis status transition");
    }

    if (projectItemId) {
      const project = await db
        .prepare(
          `SELECT id FROM content_items WHERE id = ? AND kind = 'project' LIMIT 1`,
        )
        .bind(projectItemId)
        .first<{ id: string }>();
      if (!project) {
        throw new Error("Hypothesis project must reference a project content item");
      }
    }

    const now = new Date().toISOString();
    const resolvedStartedAt =
      status === "running"
        ? (startedAt ?? existing.started_at ?? now)
        : startedAt;
    const resolvedConcludedAt =
      status === "abandoned"
        ? (existing.concluded_at ?? now)
        : status === "concluded"
          ? existing.concluded_at
          : null;
    const uniqueTagIds = [...new Set(tagIds)];

    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE hypotheses
           SET slug = ?, project_item_id = ?, category_id = ?,
               statement = ?, rationale = ?, success_criteria = ?,
               measurement_plan = ?, status = ?, public_summary = ?,
               confidence_before = ?, started_at = ?, review_due_at = ?,
               concluded_at = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          nextSlug,
          projectItemId,
          categoryId,
          values.statement.trim(),
          (values.rationale ?? "").trim(),
          values.successCriteria.trim(),
          (values.measurementPlan ?? "").trim(),
          status,
          emptyToNull(values.publicSummary),
          confidenceBefore,
          resolvedStartedAt,
          reviewDueAt,
          resolvedConcludedAt,
          now,
          hypothesisId,
        ),
      db
        .prepare(`DELETE FROM hypothesis_tags WHERE hypothesis_id = ?`)
        .bind(hypothesisId),
      ...uniqueTagIds.map((tagId, idx) =>
        db
          .prepare(
            `INSERT INTO hypothesis_tags (hypothesis_id, tag_id, sort_order, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(hypothesisId, tagId, idx, now),
      ),
    ];

    await db.batch(statements);
  } catch (error) {
    console.error("D1 hypothesis update failed", {
      operation: "update hypothesis",
      hypothesisId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "가설을 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values,
    };
  }

  revalidateHypothesisPaths(hypothesisId);
  redirect(getHypothesisWriterResultPath(hypothesisId, "saved"));
}

export async function createHypothesisActivityAction(
  _previousState: HypothesisActivityActionState,
  formData: FormData,
): Promise<HypothesisActivityActionState> {
  const parsed = parseCreateHypothesisActivityFormData(formData);
  if (!parsed.ok) return parsed.state;

  const { db, user } = await requireAdminSession(
    getHypothesisWriterPath(parsed.input.hypothesisId),
  );

  try {
    if (parsed.input.relatedContentItemId) {
      const related = await db
        .prepare(
          `SELECT id FROM content_items WHERE id = ? AND kind IN ('post', 'idea') LIMIT 1`,
        )
        .bind(parsed.input.relatedContentItemId)
        .first<{ id: string }>();
      if (!related) {
        throw new Error("Activity related content must reference a post or idea");
      }
    }

    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO hypothesis_activities (
           id, hypothesis_id, related_content_item_id, activity_type,
           title, description, started_at, completed_at, published_at,
           created_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        parsed.input.hypothesisId,
        parsed.input.relatedContentItemId,
        parsed.input.activityType,
        parsed.input.values.title.trim(),
        (parsed.input.values.description ?? "").trim(),
        parsed.input.startedAt,
        parsed.input.completedAt,
        user.id,
        now,
        now,
      )
      .run();
  } catch (error) {
    console.error("D1 hypothesis activity creation failed", {
      operation: "create hypothesis activity",
      hypothesisId: parsed.input.hypothesisId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "활동을 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values: parsed.input.values,
    };
  }

  revalidateHypothesisPaths(parsed.input.hypothesisId);
  redirect(
    getHypothesisWriterResultPath(
      parsed.input.hypothesisId,
      "activity-created",
    ),
  );
}

export async function updateHypothesisActivityAction(
  _previousState: HypothesisActivityActionState,
  formData: FormData,
): Promise<HypothesisActivityActionState> {
  const parsed = parseUpdateHypothesisActivityFormData(formData);
  if (!parsed.ok) return parsed.state;

  const { db } = await requireAdminSession(
    getHypothesisWriterPath(parsed.input.hypothesisId),
  );

  try {
    if (parsed.input.relatedContentItemId) {
      const related = await db
        .prepare(
          `SELECT id FROM content_items WHERE id = ? AND kind IN ('post', 'idea') LIMIT 1`,
        )
        .bind(parsed.input.relatedContentItemId)
        .first<{ id: string }>();
      if (!related) {
        throw new Error("Activity related content must reference a post or idea");
      }
    }

    const now = new Date().toISOString();
    const result = await db
      .prepare(
        `UPDATE hypothesis_activities
         SET related_content_item_id = ?, activity_type = ?, title = ?,
             description = ?, started_at = ?, completed_at = ?,
             published_at = NULL, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        parsed.input.relatedContentItemId,
        parsed.input.activityType,
        parsed.input.values.title.trim(),
        (parsed.input.values.description ?? "").trim(),
        parsed.input.startedAt,
        parsed.input.completedAt,
        now,
        parsed.input.values.activityId,
      )
      .run();

    if (!result.meta || result.meta.changes === 0) {
      throw new Error("Hypothesis activity does not exist");
    }
  } catch (error) {
    console.error("D1 hypothesis activity update failed", {
      operation: "update hypothesis activity",
      hypothesisId: parsed.input.hypothesisId,
      activityId: parsed.input.values.activityId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "활동을 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values: parsed.input.values,
    };
  }

  revalidateHypothesisPaths(parsed.input.hypothesisId);
  redirect(
    getHypothesisWriterResultPath(
      parsed.input.hypothesisId,
      "activity-updated",
    ),
  );
}

export async function createHypothesisEvidenceAction(
  _previousState: HypothesisEvidenceActionState,
  formData: FormData,
): Promise<HypothesisEvidenceActionState> {
  const parsed = parseCreateHypothesisEvidenceFormData(formData);
  if (!parsed.ok) return parsed.state;

  const { db, user } = await requireAdminSession(
    getHypothesisWriterPath(parsed.input.values.hypothesisId),
  );

  try {
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO hypothesis_evidence (
           id, activity_id, evidence_type, summary, details_markdown,
           source_url, observed_at, published_at, created_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        parsed.input.activityId,
        parsed.input.evidenceType,
        parsed.input.values.summary.trim(),
        parsed.input.values.detailsMarkdown ?? "",
        emptyToNull(parsed.input.sourceUrl),
        parsed.input.observedAt,
        user.id,
        now,
        now,
      )
      .run();
  } catch (error) {
    console.error("D1 hypothesis evidence creation failed", {
      operation: "create hypothesis evidence",
      activityId: parsed.input.activityId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "증거를 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values: parsed.input.values,
    };
  }

  revalidateHypothesisPaths(parsed.input.values.hypothesisId);
  redirect(
    getHypothesisWriterResultPath(
      parsed.input.values.hypothesisId,
      "evidence-created",
    ),
  );
}

export async function updateHypothesisEvidenceAction(
  _previousState: HypothesisEvidenceActionState,
  formData: FormData,
): Promise<HypothesisEvidenceActionState> {
  const parsed = parseUpdateHypothesisEvidenceFormData(formData);
  if (!parsed.ok) return parsed.state;

  const { db } = await requireAdminSession(
    getHypothesisWriterPath(parsed.input.values.hypothesisId),
  );

  try {
    const now = new Date().toISOString();
    const result = await db
      .prepare(
        `UPDATE hypothesis_evidence
         SET evidence_type = ?, summary = ?, details_markdown = ?,
             source_url = ?, observed_at = ?, published_at = NULL, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        parsed.input.evidenceType,
        parsed.input.values.summary.trim(),
        parsed.input.values.detailsMarkdown ?? "",
        emptyToNull(parsed.input.sourceUrl),
        parsed.input.observedAt,
        now,
        parsed.input.values.evidenceId,
      )
      .run();

    if (!result.meta || result.meta.changes === 0) {
      throw new Error("Hypothesis evidence does not exist");
    }
  } catch (error) {
    console.error("D1 hypothesis evidence update failed", {
      operation: "update hypothesis evidence",
      hypothesisId: parsed.input.values.hypothesisId,
      evidenceId: parsed.input.values.evidenceId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "증거를 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values: parsed.input.values,
    };
  }

  revalidateHypothesisPaths(parsed.input.values.hypothesisId);
  redirect(
    getHypothesisWriterResultPath(
      parsed.input.values.hypothesisId,
      "evidence-updated",
    ),
  );
}

async function saveHypothesisDecision(
  formData: FormData,
  parser: typeof parseConcludeHypothesisFormData,
  mode: "conclude" | "correct",
): Promise<HypothesisDecisionActionState> {
  const parsed = parser(formData);
  if (!parsed.ok) return parsed.state;

  const { db, user } = await requireAdminSession(
    getHypothesisWriterPath(parsed.input.hypothesisId),
  );

  try {
    const existing = await db
      .prepare(`SELECT id, status FROM hypotheses WHERE id = ? LIMIT 1`)
      .bind(parsed.input.hypothesisId)
      .first<{ id: string; status: string }>();

    if (!existing) {
      throw new Error("Hypothesis does not exist");
    }

    const now = new Date().toISOString();
    const decisionId = crypto.randomUUID();

    if (mode === "conclude") {
      if (existing.status !== "running") {
        throw new Error("Only a running hypothesis can be concluded");
      }

      await db.batch([
        db
          .prepare(
            `INSERT INTO hypothesis_decisions (
               id, hypothesis_id, verdict, reasoning, confidence_after,
               failure_type, is_current, decided_at, created_by, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          )
          .bind(
            decisionId,
            parsed.input.hypothesisId,
            parsed.input.verdict,
            parsed.input.values.reasoning.trim(),
            parsed.input.confidenceAfter,
            parsed.input.failureType,
            parsed.input.decidedAt,
            user.id,
            now,
          ),
        db
          .prepare(
            `UPDATE hypotheses
             SET status = 'concluded', concluded_at = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(parsed.input.decidedAt, now, parsed.input.hypothesisId),
      ]);
    } else {
      if (existing.status !== "concluded") {
        throw new Error("Only a concluded hypothesis decision can be corrected");
      }

      const currentDecision = await db
        .prepare(
          `SELECT id FROM hypothesis_decisions
           WHERE hypothesis_id = ? AND is_current = 1
           LIMIT 1`,
        )
        .bind(parsed.input.hypothesisId)
        .first<{ id: string }>();

      if (!currentDecision) {
        throw new Error("Current hypothesis decision does not exist");
      }

      await db.batch([
        db
          .prepare(
            `UPDATE hypothesis_decisions
             SET is_current = 0
             WHERE hypothesis_id = ? AND is_current = 1`,
          )
          .bind(parsed.input.hypothesisId),
        db
          .prepare(
            `INSERT INTO hypothesis_decisions (
               id, hypothesis_id, verdict, reasoning, confidence_after,
               failure_type, is_current, decided_at, created_by, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          )
          .bind(
            decisionId,
            parsed.input.hypothesisId,
            parsed.input.verdict,
            parsed.input.values.reasoning.trim(),
            parsed.input.confidenceAfter,
            parsed.input.failureType,
            parsed.input.decidedAt,
            user.id,
            now,
          ),
      ]);
    }
  } catch (error) {
    console.error("D1 hypothesis decision mutation failed", {
      operation: mode,
      hypothesisId: parsed.input.hypothesisId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "판정을 저장하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values: parsed.input.values,
    };
  }

  revalidateHypothesisPaths(parsed.input.hypothesisId);
  redirect(
    getHypothesisWriterResultPath(
      parsed.input.hypothesisId,
      mode === "conclude" ? "concluded" : "decision-corrected",
    ),
  );
}

export async function concludeHypothesisAction(
  _previousState: HypothesisDecisionActionState,
  formData: FormData,
): Promise<HypothesisDecisionActionState> {
  return saveHypothesisDecision(
    formData,
    parseConcludeHypothesisFormData,
    "conclude",
  );
}

export async function correctHypothesisDecisionAction(
  _previousState: HypothesisDecisionActionState,
  formData: FormData,
): Promise<HypothesisDecisionActionState> {
  return saveHypothesisDecision(
    formData,
    parseCorrectHypothesisDecisionFormData,
    "correct",
  );
}

export async function changeHypothesisPublicationAction(
  _previousState: HypothesisPublicationActionState,
  formData: FormData,
): Promise<HypothesisPublicationActionState> {
  const parsed = parseHypothesisPublicationIntentFormData(formData);
  if (!parsed.ok) return parsed.state;

  const { db } = await requireAdminSession(
    getHypothesisWriterPath(parsed.input.hypothesisId),
  );

  try {
    const existing = await db
      .prepare(
        `SELECT id, visibility, public_summary, published_at
         FROM hypotheses
         WHERE id = ?
         LIMIT 1`,
      )
      .bind(parsed.input.hypothesisId)
      .first<
        Pick<
          ExistingHypothesisRow,
          "id" | "visibility" | "public_summary" | "published_at"
        >
      >();

    if (!existing) {
      throw new Error("Hypothesis does not exist");
    }

    const now = new Date().toISOString();

    if (parsed.input.intent === "publish") {
      if (!existing.public_summary || existing.public_summary.trim() === "") {
        throw new Error("Public hypothesis summary is required");
      }

      await db.batch([
        db
          .prepare(
            `UPDATE hypotheses
             SET visibility = 'public',
                 published_at = COALESCE(published_at, ?),
                 updated_at = ?
             WHERE id = ?`,
          )
          .bind(now, now, parsed.input.hypothesisId),
        db
          .prepare(
            `UPDATE hypothesis_activities
             SET published_at = ?, updated_at = ?
             WHERE hypothesis_id = ? AND published_at IS NULL`,
          )
          .bind(now, now, parsed.input.hypothesisId),
        db
          .prepare(
            `UPDATE hypothesis_evidence
             SET published_at = ?, updated_at = ?
             WHERE published_at IS NULL
               AND activity_id IN (
                 SELECT id FROM hypothesis_activities
                 WHERE hypothesis_id = ? AND published_at IS NOT NULL
               )`,
          )
          .bind(now, now, parsed.input.hypothesisId),
      ]);
    } else if (parsed.input.intent === "publish_changes") {
      if (existing.visibility !== "public") {
        throw new Error("Only a public hypothesis can publish changes");
      }

      await db.batch([
        db
          .prepare(
            `UPDATE hypothesis_activities
             SET published_at = ?, updated_at = ?
             WHERE hypothesis_id = ? AND published_at IS NULL`,
          )
          .bind(now, now, parsed.input.hypothesisId),
        db
          .prepare(
            `UPDATE hypothesis_evidence
             SET published_at = ?, updated_at = ?
             WHERE published_at IS NULL
               AND activity_id IN (
                 SELECT id FROM hypothesis_activities
                 WHERE hypothesis_id = ? AND published_at IS NOT NULL
               )`,
          )
          .bind(now, now, parsed.input.hypothesisId),
      ]);
    } else {
      await db
        .prepare(
          `UPDATE hypotheses
           SET visibility = 'private', updated_at = ?
           WHERE id = ?`,
        )
        .bind(now, parsed.input.hypothesisId)
        .run();
    }
  } catch (error) {
    console.error("D1 hypothesis publication mutation failed", {
      operation: parsed.input.intent,
      hypothesisId: parsed.input.hypothesisId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "공개 상태를 변경하지 못했습니다. 다시 시도해 주세요.",
      fieldErrors: {},
      values: parsed.input.values,
    };
  }

  revalidateHypothesisPaths(parsed.input.hypothesisId);
  redirect(
    getHypothesisWriterResultPath(
      parsed.input.hypothesisId,
      parsed.input.intent,
    ),
  );
}

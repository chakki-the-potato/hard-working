-- Hard_Working Cloudflare D1 (SQLite) initial schema
-- Migrated from Supabase PostgreSQL schema

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS tags_name_lower_key
  ON tags (lower(name));

CREATE TABLE IF NOT EXISTS content_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('post', 'idea', 'project')),
  slug TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE CHECK (
    path LIKE '/%'
    AND path NOT LIKE '%/'
    AND path NOT LIKE '%//%'
  ),
  parent_item_id TEXT REFERENCES content_items(id) ON DELETE SET NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS content_items_parent_idx
  ON content_items (parent_item_id);

CREATE INDEX IF NOT EXISTS content_items_kind_idx
  ON content_items (kind);

CREATE TABLE IF NOT EXISTS content_assets (
  id TEXT PRIMARY KEY,
  content_item_id TEXT NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  bucket_id TEXT NOT NULL DEFAULT 'content-assets' CHECK (length(trim(bucket_id)) > 0),
  storage_path TEXT NOT NULL CHECK (
    length(trim(storage_path)) > 0
    AND storage_path NOT LIKE '/%'
    AND storage_path NOT LIKE '%//%'
  ),
  alt_text TEXT,
  mime_type TEXT,
  byte_size INTEGER CHECK (byte_size IS NULL OR byte_size >= 0),
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (bucket_id, storage_path)
);

CREATE INDEX IF NOT EXISTS content_assets_item_idx
  ON content_assets (content_item_id);

CREATE TABLE IF NOT EXISTS content_asset_chunks (
  asset_id TEXT NOT NULL REFERENCES content_assets(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  data BLOB NOT NULL,
  PRIMARY KEY (asset_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS content_versions (
  id TEXT PRIMARY KEY,
  content_item_id TEXT NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'archived')),
  version_label TEXT,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT,
  summary TEXT,
  body_markdown TEXT NOT NULL DEFAULT '',
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  hero_asset_id TEXT REFERENCES content_assets(id) ON DELETE SET NULL,
  seo_title TEXT,
  seo_description TEXT,
  demo_url TEXT,
  repository_url TEXT,
  role TEXT,
  period TEXT,
  outcome TEXT,
  published_at TEXT,
  archived_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (content_item_id, revision_number),
  CHECK (
    (state = 'draft' AND published_at IS NULL AND archived_at IS NULL)
    OR (state = 'published' AND published_at IS NOT NULL AND archived_at IS NULL)
    OR (state = 'archived' AND published_at IS NOT NULL AND archived_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS content_versions_one_draft_per_item
  ON content_versions (content_item_id)
  WHERE state = 'draft';

CREATE UNIQUE INDEX IF NOT EXISTS content_versions_one_published_per_item
  ON content_versions (content_item_id)
  WHERE state = 'published';

CREATE INDEX IF NOT EXISTS content_versions_public_listing_idx
  ON content_versions (state, published_at DESC);

CREATE INDEX IF NOT EXISTS content_versions_category_idx
  ON content_versions (category_id);

CREATE TABLE IF NOT EXISTS project_version_details (
  content_version_id TEXT PRIMARY KEY REFERENCES content_versions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'paused')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS content_version_tags (
  content_version_id TEXT NOT NULL REFERENCES content_versions(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (content_version_id, tag_id)
);

CREATE INDEX IF NOT EXISTS content_version_tags_tag_idx
  ON content_version_tags (tag_id, content_version_id);

CREATE TABLE IF NOT EXISTS content_redirects (
  id TEXT PRIMARY KEY,
  source_path TEXT NOT NULL UNIQUE CHECK (
    source_path LIKE '/%'
    AND source_path NOT LIKE '%/'
    AND source_path NOT LIKE '%//%'
  ),
  target_item_id TEXT NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  status_code INTEGER NOT NULL DEFAULT 308 CHECK (status_code IN (301, 308)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS content_redirects_target_idx
  ON content_redirects (target_item_id);

CREATE TABLE IF NOT EXISTS hypotheses (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  project_item_id TEXT REFERENCES content_items(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  parent_hypothesis_id TEXT REFERENCES hypotheses(id) ON DELETE RESTRICT,
  parent_relation TEXT,
  statement TEXT NOT NULL CHECK (length(trim(statement)) > 0),
  rationale TEXT NOT NULL DEFAULT '',
  success_criteria TEXT NOT NULL CHECK (length(trim(success_criteria)) > 0),
  measurement_plan TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'planned', 'running', 'concluded', 'abandoned')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  public_summary TEXT,
  confidence_before INTEGER CHECK (confidence_before IS NULL OR (confidence_before >= 0 AND confidence_before <= 100)),
  started_at TEXT,
  review_due_at TEXT,
  concluded_at TEXT,
  published_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (parent_hypothesis_id IS NULL AND parent_relation IS NULL)
    OR (parent_hypothesis_id IS NOT NULL AND parent_relation IN ('follow_up', 'pivot', 'retry', 'refinement'))
  ),
  CHECK (parent_hypothesis_id IS NULL OR parent_hypothesis_id <> id),
  CHECK (
    visibility = 'private'
    OR (published_at IS NOT NULL AND length(trim(coalesce(public_summary, ''))) > 0)
  ),
  CHECK (
    (status IN ('concluded', 'abandoned') AND concluded_at IS NOT NULL)
    OR (status NOT IN ('concluded', 'abandoned') AND concluded_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS hypotheses_project_visibility_idx
  ON hypotheses (project_item_id, visibility, published_at DESC);

CREATE INDEX IF NOT EXISTS hypotheses_status_review_idx
  ON hypotheses (status, review_due_at);

CREATE INDEX IF NOT EXISTS hypotheses_category_visibility_idx
  ON hypotheses (category_id, visibility, published_at DESC);

CREATE INDEX IF NOT EXISTS hypotheses_parent_idx
  ON hypotheses (parent_hypothesis_id);

CREATE TABLE IF NOT EXISTS hypothesis_tags (
  hypothesis_id TEXT NOT NULL REFERENCES hypotheses(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (hypothesis_id, tag_id)
);

CREATE INDEX IF NOT EXISTS hypothesis_tags_tag_idx
  ON hypothesis_tags (tag_id, hypothesis_id);

CREATE TABLE IF NOT EXISTS hypothesis_activities (
  id TEXT PRIMARY KEY,
  hypothesis_id TEXT NOT NULL REFERENCES hypotheses(id) ON DELETE CASCADE,
  related_content_item_id TEXT REFERENCES content_items(id) ON DELETE RESTRICT,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('experiment', 'interview', 'build', 'launch', 'analysis', 'other')),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  completed_at TEXT,
  published_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (completed_at IS NULL OR completed_at >= started_at)
);

CREATE INDEX IF NOT EXISTS hypothesis_activities_hypothesis_started_idx
  ON hypothesis_activities (hypothesis_id, started_at DESC);

CREATE INDEX IF NOT EXISTS hypothesis_activities_hypothesis_published_idx
  ON hypothesis_activities (hypothesis_id, published_at);

CREATE INDEX IF NOT EXISTS hypothesis_activities_related_content_idx
  ON hypothesis_activities (related_content_item_id);

CREATE TABLE IF NOT EXISTS hypothesis_evidence (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES hypothesis_activities(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('metric', 'observation', 'feedback', 'artifact', 'source', 'other')),
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
  details_markdown TEXT NOT NULL DEFAULT '',
  source_url TEXT CHECK (source_url IS NULL OR source_url LIKE 'http://%' OR source_url LIKE 'https://%'),
  observed_at TEXT NOT NULL,
  published_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS hypothesis_evidence_activity_observed_idx
  ON hypothesis_evidence (activity_id, observed_at DESC);

CREATE INDEX IF NOT EXISTS hypothesis_evidence_activity_published_idx
  ON hypothesis_evidence (activity_id, published_at);

CREATE TABLE IF NOT EXISTS hypothesis_decisions (
  id TEXT PRIMARY KEY,
  hypothesis_id TEXT NOT NULL REFERENCES hypotheses(id) ON DELETE CASCADE,
  verdict TEXT NOT NULL CHECK (verdict IN ('supported', 'rejected', 'inconclusive', 'pivoted')),
  reasoning TEXT NOT NULL CHECK (length(trim(reasoning)) > 0),
  confidence_after INTEGER CHECK (confidence_after IS NULL OR (confidence_after >= 0 AND confidence_after <= 100)),
  failure_type TEXT CHECK (
    failure_type IS NULL
    OR failure_type IN (
      'hypothesis_error',
      'experiment_design',
      'execution_incomplete',
      'insufficient_data',
      'external_condition'
    )
  ),
  is_current INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1)),
  decided_at TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS hypothesis_decisions_hypothesis_decided_idx
  ON hypothesis_decisions (hypothesis_id, decided_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS hypothesis_decisions_one_current_idx
  ON hypothesis_decisions (hypothesis_id)
  WHERE is_current = 1;

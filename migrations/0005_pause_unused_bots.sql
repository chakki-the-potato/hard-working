UPDATE project_version_details
SET status = 'paused'
WHERE status = 'active'
  AND content_version_id IN (
    SELECT v.id
    FROM content_versions v
    JOIN content_items i ON i.id = v.content_item_id
    WHERE i.path IN ('/projects/blog-draft-bot', '/projects/idea-capture-bot')
      AND v.state IN ('published', 'draft')
  );

-- 0004: Media management (ADM-02, owner request 2026-12-02).
-- The parent can delete an uploaded page FILE to free disk space while the submission, its scores, feedback and
-- learning evidence stay. A deleted page keeps its row (page number, type, original size) with storage_key = NULL.

ALTER TABLE submission_pages ALTER COLUMN storage_key DROP NOT NULL;
ALTER TABLE submission_pages ADD COLUMN created_at timestamptz;
ALTER TABLE submission_pages ADD COLUMN deleted_at timestamptz;
ALTER TABLE submission_pages ADD COLUMN deleted_by integer REFERENCES users(id) ON DELETE SET NULL;

-- Existing pages: upload time = submission creation time.
UPDATE submission_pages p SET created_at = s.created_at FROM submissions s WHERE s.id = p.submission_id;
ALTER TABLE submission_pages ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE submission_pages ALTER COLUMN created_at SET NOT NULL;

-- A page either has its file or is marked deleted, never both / neither.
ALTER TABLE submission_pages ADD CONSTRAINT submission_pages_file_or_deleted
  CHECK ((storage_key IS NULL) = (deleted_at IS NOT NULL));

CREATE INDEX submission_pages_live_idx ON submission_pages (created_at DESC) WHERE deleted_at IS NULL;

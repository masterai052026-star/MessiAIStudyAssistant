-- 0002: student self-check results from Gemini (ADR-0004). Non-destructive: widens a CHECK constraint.
ALTER TABLE grading_results DROP CONSTRAINT grading_results_source_check;
ALTER TABLE grading_results ADD CONSTRAINT grading_results_source_check
  CHECK (source IN ('mock','deterministic','manual','override','import','self_check'));

-- Student self-check is OFF until the parent enables it in Settings.
INSERT INTO settings (key, value) VALUES ('student_gemini_enabled', 'false') ON CONFLICT (key) DO NOTHING;

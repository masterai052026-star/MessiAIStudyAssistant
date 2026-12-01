-- 0001 initial schema (PostgreSQL). Forward-only: never edit after it has been applied; add a new file.
-- Requirement IDs: AUTH-01, CUR-01, SUB-01, GRD-01..03, PLAN-01, DASH-01, I18N-01, AI-01, AI-02, ADM-01

CREATE TABLE users (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      text NOT NULL CHECK (username ~ '^[a-zA-Z0-9._-]{3,40}$'),
  display_name  text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 100),
  password_hash text,
  role          text NOT NULL CHECK (role IN ('admin','student')),
  locale        text NOT NULL DEFAULT 'vi' CHECK (locale IN ('vi','en')),
  ai_language   text NOT NULL DEFAULT 'vi' CHECK (ai_language IN ('vi','en','both')),
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_lower_uq ON users (lower(username));

CREATE TABLE auth_sessions (
  token_hash text PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions (user_id);

CREATE TABLE auth_tokens (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('invite','reset')),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE TABLE grades (
  id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code    text NOT NULL UNIQUE,
  name_vi text NOT NULL,
  name_en text NOT NULL,
  sort    integer NOT NULL DEFAULT 0
);

CREATE TABLE students (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id  integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  grade_id integer NOT NULL REFERENCES grades(id)
);

CREATE TABLE parent_students (
  parent_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id     integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_user_id, student_id)
);
CREATE INDEX parent_students_student_idx ON parent_students (student_id);

CREATE TABLE subjects (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  grade_id integer NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  code     text NOT NULL,
  name_vi  text NOT NULL,
  name_en  text NOT NULL,
  UNIQUE (grade_id, code)
);

CREATE TABLE curriculum_versions (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject_id integer NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  name       text NOT NULL,
  status     text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','retired')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- at most one active curriculum version per subject
CREATE UNIQUE INDEX curriculum_versions_one_active ON curriculum_versions (subject_id) WHERE status = 'active';

CREATE TABLE topics (
  id                    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  curriculum_version_id integer NOT NULL REFERENCES curriculum_versions(id) ON DELETE CASCADE,
  parent_id             integer REFERENCES topics(id) ON DELETE CASCADE,
  name_vi               text NOT NULL,
  name_en               text NOT NULL,
  sort                  integer NOT NULL DEFAULT 0
);
CREATE INDEX topics_version_idx ON topics (curriculum_version_id);

CREATE TABLE resources (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id integer NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  title    text NOT NULL,
  url      text CHECK (url IS NULL OR url ~ '^https?://'),
  note     text
);

CREATE TABLE rubrics (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject_id    integer NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  name          text NOT NULL,
  criteria      jsonb NOT NULL,
  max_score     numeric(6,2) NOT NULL CHECK (max_score > 0)
);

CREATE TABLE assignments (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id    integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id    integer NOT NULL REFERENCES subjects(id),
  topic_id      integer REFERENCES topics(id) ON DELETE SET NULL,
  rubric_id     integer REFERENCES rubrics(id) ON DELETE SET NULL,
  title         text NOT NULL,
  instructions  text,
  question_text text,
  answer_key    text,
  due_date      date,
  status        text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','done')),
  completed_at  timestamptz,
  minutes_spent integer CHECK (minutes_spent IS NULL OR minutes_spent BETWEEN 0 AND 1440),
  created_by    integer REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assignments_student_due_idx ON assignments (student_id, due_date);

CREATE TABLE goals (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id   integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  period       text NOT NULL CHECK (period IN ('daily','weekly')),
  description  text NOT NULL,
  target_count integer NOT NULL DEFAULT 1 CHECK (target_count > 0),
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE submissions (
  id                  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id          integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  assignment_id       integer REFERENCES assignments(id) ON DELETE SET NULL,
  subject_id          integer NOT NULL REFERENCES subjects(id),
  topic_id            integer REFERENCES topics(id) ON DELETE SET NULL,
  rubric_id           integer REFERENCES rubrics(id) ON DELETE SET NULL,
  question_text       text,
  answer_key          text,
  student_answer_text text,
  status              text NOT NULL CHECK (status IN ('needs_clarification','queued','grading','awaiting_review','accepted','failed')),
  clarification_note  text,
  created_by          integer REFERENCES users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX submissions_student_idx ON submissions (student_id, created_at DESC);
CREATE INDEX submissions_status_idx ON submissions (status);

CREATE TABLE submission_pages (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  submission_id integer NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  page_no       integer NOT NULL CHECK (page_no >= 1),
  storage_key   text NOT NULL UNIQUE,
  mime          text NOT NULL CHECK (mime IN ('image/jpeg','image/png','application/pdf')),
  size_bytes    integer NOT NULL CHECK (size_bytes > 0),
  UNIQUE (submission_id, page_no)
);

CREATE TABLE grading_jobs (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  submission_id   integer NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL UNIQUE,
  status          text NOT NULL CHECK (status IN ('queued','running','done','failed')),
  mode            text NOT NULL CHECK (mode IN ('manual','mock','local','api')),
  attempts        integer NOT NULL DEFAULT 0,
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX grading_jobs_status_idx ON grading_jobs (status, updated_at);

CREATE TABLE grading_results (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  submission_id integer NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  revision      integer NOT NULL,
  source        text NOT NULL CHECK (source IN ('mock','deterministic','manual','override','import')),
  status        text NOT NULL CHECK (status IN ('pending_review','accepted','superseded','rejected')),
  score         numeric(6,2),
  max_score     numeric(6,2),
  provisional   boolean NOT NULL DEFAULT false,
  confidence    text CHECK (confidence IN ('low','medium','high')),
  payload       jsonb NOT NULL,
  reviewer_id   integer REFERENCES users(id) ON DELETE SET NULL,
  reason        text,
  supersedes_id integer REFERENCES grading_results(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  reviewed_at   timestamptz,
  UNIQUE (submission_id, revision),
  CHECK (score IS NULL OR (max_score IS NOT NULL AND score >= 0 AND score <= max_score))
);
-- GRD-03: at most one accepted result per submission
CREATE UNIQUE INDEX grading_results_one_accepted ON grading_results (submission_id) WHERE status = 'accepted';

CREATE TABLE mastery_evidence (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id    integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  topic_id      integer NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  submission_id integer NOT NULL UNIQUE REFERENCES submissions(id) ON DELETE CASCADE,
  result_id     integer NOT NULL REFERENCES grading_results(id) ON DELETE CASCADE,
  score_pct     numeric(5,2) NOT NULL CHECK (score_pct BETWEEN 0 AND 100),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mastery_evidence_student_topic_idx ON mastery_evidence (student_id, topic_id);

CREATE TABLE ai_providers (
  id                  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                text NOT NULL UNIQUE,
  mode                text NOT NULL CHECK (mode IN ('mock','manual','local','api')),
  model               text NOT NULL,
  child_data_approved boolean NOT NULL DEFAULT false,
  paid                boolean NOT NULL DEFAULT false,
  enabled             boolean NOT NULL DEFAULT false,
  secret_env_var      text CHECK (secret_env_var IS NULL OR secret_env_var ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  monthly_token_limit integer NOT NULL DEFAULT 0 CHECK (monthly_token_limit >= 0),
  monthly_cost_limit  numeric(10,2) NOT NULL DEFAULT 0 CHECK (monthly_cost_limit >= 0),
  currency            text NOT NULL DEFAULT 'USD'
);

CREATE TABLE ai_usage (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider_id     integer NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
  job_id          integer REFERENCES grading_jobs(id) ON DELETE SET NULL,
  period          text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  status          text NOT NULL CHECK (status IN ('reserved','settled','released')),
  reserved_tokens integer NOT NULL DEFAULT 0,
  reserved_cost   numeric(10,4) NOT NULL DEFAULT 0,
  input_tokens    integer,
  output_tokens   integer,
  cost            numeric(10,4),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_provider_period_idx ON ai_usage (provider_id, period);

CREATE TABLE settings (
  key   text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id   integer REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  entity     text,
  entity_id  text,
  detail     jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- Reference data named in PRD CUR-01. Topics/books are owner-managed (curriculum series is TBD), not seeded.
INSERT INTO grades (code, name_vi, name_en, sort) VALUES ('G5', 'Lớp 5', 'Grade 5', 5);
INSERT INTO subjects (grade_id, code, name_vi, name_en)
SELECT g.id, s.code, s.name_vi, s.name_en
FROM grades g, (VALUES
  ('MATH',   'Toán',              'Math'),
  ('VIET',   'Tiếng Việt',        'Vietnamese'),
  ('ENG',    'Tiếng Anh',         'English'),
  ('SCI',    'Khoa học',          'Science'),
  ('HISGEO', 'Lịch sử và Địa lí', 'History & Geography'),
  ('IT',     'Tin học',           'IT')
) AS s(code, name_vi, name_en)
WHERE g.code = 'G5';

-- AI-01: only non-network, free modes exist by default. No paid provider is seeded.
INSERT INTO ai_providers (name, mode, model, child_data_approved, paid, enabled) VALUES
  ('Manual (parent)',  'manual', 'none',           true, false, true),
  ('Mock (synthetic)', 'mock',   'mock-grader-v1', true, false, true);

INSERT INTO settings (key, value) VALUES
  ('ai_mode', 'manual'),
  ('max_upload_mb', '10'),
  ('max_pages', '10');

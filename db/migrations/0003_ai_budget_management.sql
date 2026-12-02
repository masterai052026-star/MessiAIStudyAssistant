-- 0003: AI Budget & Usage Management + automatic grading via external LLM (ADR-0005). Non-destructive.

-- Provider configuration: API type, model choice, pricing, limits, behaviour.
ALTER TABLE ai_providers
  ADD COLUMN api_type text NOT NULL DEFAULT 'none' CHECK (api_type IN ('none','anthropic')),
  ADD COLUMN input_price_per_mtok  numeric(10,4) NOT NULL DEFAULT 0 CHECK (input_price_per_mtok >= 0),
  ADD COLUMN output_price_per_mtok numeric(10,4) NOT NULL DEFAULT 0 CHECK (output_price_per_mtok >= 0),
  ADD COLUMN daily_cost_limit numeric(10,2) NOT NULL DEFAULT 0 CHECK (daily_cost_limit >= 0),
  ADD COLUMN per_student_daily_calls integer NOT NULL DEFAULT 20 CHECK (per_student_daily_calls >= 0),
  ADD COLUMN max_pages_per_call integer NOT NULL DEFAULT 6 CHECK (max_pages_per_call BETWEEN 1 AND 20),
  ADD COLUMN max_output_tokens integer NOT NULL DEFAULT 8000 CHECK (max_output_tokens BETWEEN 1000 AND 64000),
  ADD COLUMN effort text NOT NULL DEFAULT 'medium' CHECK (effort IN ('low','medium','high')),
  ADD COLUMN terms_url text,
  ADD COLUMN notes text;

-- Detailed call log (one row per attempt).
ALTER TABLE ai_usage
  ADD COLUMN model text,
  ADD COLUMN student_id integer REFERENCES students(id) ON DELETE SET NULL,
  ADD COLUMN subject_id integer REFERENCES subjects(id) ON DELETE SET NULL,
  ADD COLUMN submission_id integer REFERENCES submissions(id) ON DELETE SET NULL,
  ADD COLUMN latency_ms integer,
  ADD COLUMN outcome text CHECK (outcome IN ('ok','refusal','error','blocked','invalid_output')),
  ADD COLUMN error text,
  ADD COLUMN request_id text;
CREATE INDEX ai_usage_created_idx ON ai_usage (created_at DESC);
CREATE INDEX ai_usage_student_day_idx ON ai_usage (student_id, created_at);

-- Results produced by the external LLM.
ALTER TABLE grading_results DROP CONSTRAINT grading_results_source_check;
ALTER TABLE grading_results ADD CONSTRAINT grading_results_source_check
  CHECK (source IN ('mock','deterministic','manual','override','import','self_check','ai'));

-- Seed the owner-selected provider (2026-12-02): Claude Sonnet 5.5. Starts DISABLED and NOT approved:
-- the parent enables it in Admin → AI Budget after adding ANTHROPIC_API_KEY to .env.
INSERT INTO ai_providers (name, mode, model, child_data_approved, paid, enabled, secret_env_var,
                          monthly_token_limit, monthly_cost_limit, currency, api_type,
                          input_price_per_mtok, output_price_per_mtok, daily_cost_limit, terms_url, notes)
VALUES ('Anthropic Claude', 'api', 'claude-sonnet-5-5', false, true, false, 'ANTHROPIC_API_KEY',
        0, 4.00, 'USD', 'anthropic', 2.0000, 10.0000, 0.50,
        'https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors',
        'Owner choice 2026-12-02. Prepaid credit ~USD 4-5, auto-reload off.')
ON CONFLICT (name) DO NOTHING;

-- Parent notification e-mail (SMTP credentials live only in .env).
INSERT INTO settings (key, value) VALUES
  ('parent_email', ''),
  ('notify_on_submit', 'false')
ON CONFLICT (key) DO NOTHING;

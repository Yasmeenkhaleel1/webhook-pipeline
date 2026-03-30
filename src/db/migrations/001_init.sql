-- Migration 001: Initial schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── Pipelines ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS pipelines (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT        NOT NULL,
  source_token  TEXT        NOT NULL UNIQUE,
  action_type   TEXT        NOT NULL CHECK (action_type IN ('transform', 'template', 'http_request')),
  action_config JSONB       NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Subscribers ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS subscribers (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id UUID        NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  url         TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Jobs ─────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS jobs (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id   UUID        NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  status        TEXT        NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  payload       JSONB       NOT NULL DEFAULT '{}',
  result        JSONB,
  error_message TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_jobs_status     ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_pipeline   ON jobs(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);

-- ─── Delivery Attempts ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS delivery_attempts (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id         UUID        NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  subscriber_id  UUID        NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  status         TEXT        NOT NULL CHECK (status IN ('success', 'failed')),
  response_code  INT,
  error_message  TEXT,
  attempt_number INT         NOT NULL DEFAULT 1,
  attempted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_job ON delivery_attempts(job_id);

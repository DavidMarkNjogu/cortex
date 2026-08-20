-- Toolkit standalone schema
-- Postgres syntax. See TOOLKIT-STANDALONE-SPEC.md §3 for field-by-field rationale.

create extension if not exists "uuid-ossp";

create table api_keys (
  id                uuid primary key default uuid_generate_v4(),
  nickname          text not null,
  provider          text not null,          -- gemini, groq, openrouter, cerebras, etc.
  key_value         text not null,          -- encrypt at application layer before insert
  model             text,                   -- currently-active model for this key
  candidate_models  jsonb default '[]',     -- ordered fallback chain
  enabled           boolean not null default true,
  wins              integer not null default 0,
  fails             integer not null default 0,
  resting_until     timestamptz,
  created_at        timestamptz not null default now()
);
create index idx_api_keys_provider on api_keys(provider) where enabled = true;

create table bad_models (
  id         uuid primary key default uuid_generate_v4(),
  provider   text not null,
  model      text not null,
  key_id     uuid references api_keys(id) on delete cascade,
  marked_at  timestamptz not null default now(),
  unique(key_id, model)
);

create table action_log (
  id           uuid primary key default uuid_generate_v4(),
  action_type  text not null,               -- matches TOOLS registry name
  risk_level   text not null check (risk_level in ('none','low','medium','high')),
  payload      jsonb not null,
  status       text not null default 'proposed'
               check (status in ('proposed','confirmed','cancelled','executed','failed')),
  created_at   timestamptz not null default now(),
  executed_at  timestamptz
);
create index idx_action_log_status on action_log(status);

create table undo_snapshots (
  id            uuid primary key default uuid_generate_v4(),
  action_log_id uuid references action_log(id) on delete cascade,
  before_state  jsonb,
  after_state   jsonb,
  created_at    timestamptz not null default now()
);

create table workflows (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  steps       jsonb not null default '[]',
  created_at  timestamptz not null default now(),
  last_run_at timestamptz
);

create table feedback (
  id          uuid primary key default uuid_generate_v4(),
  prompt      text,
  response    text,
  rating      text,
  created_at  timestamptz not null default now()
);

create table contacts (
  id            uuid primary key default uuid_generate_v4(),
  name          text,
  email         text,
  notes         text,
  last_contact  timestamptz
);

create table flow_state (
  chat_id     text primary key,             -- Telegram chat ID
  flow_name   text not null,
  step_index  integer not null default 0,
  context     jsonb default '{}',
  updated_at  timestamptz not null default now()
);

-- OAuth tokens for Gmail/Sheets (see spec §5 — treat with same care as api_keys)
create table oauth_tokens (
  id            uuid primary key default uuid_generate_v4(),
  provider      text not null,              -- 'google_gmail' | 'google_sheets'
  access_token  text not null,              -- encrypt at application layer
  refresh_token text not null,              -- encrypt at application layer
  expires_at    timestamptz not null,
  created_at    timestamptz not null default now()
);

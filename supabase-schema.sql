-- AI Toolkit tables — prefixed with toolkit_ to share Supabase with UX-Feedback-Extension
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New Query → paste → Run)

create extension if not exists "uuid-ossp";

create table toolkit_api_keys (
  id                uuid primary key default uuid_generate_v4(),
  nickname          text not null,
  provider          text not null,
  key_value         text not null,
  model             text,
  candidate_models  jsonb default '[]',
  enabled           boolean not null default true,
  wins              integer not null default 0,
  fails             integer not null default 0,
  resting_until     timestamptz,
  created_at        timestamptz not null default now()
);

create table toolkit_bad_models (
  id         uuid primary key default uuid_generate_v4(),
  provider   text not null default '',
  model      text not null,
  key_id     uuid references toolkit_api_keys(id) on delete cascade,
  marked_at  timestamptz not null default now(),
  unique(key_id, model)
);

create table toolkit_action_log (
  id           uuid primary key default uuid_generate_v4(),
  action_type  text not null,
  risk_level   text not null check (risk_level in ('none','low','medium','high')),
  payload      jsonb not null default '{}',
  status       text not null default 'proposed'
               check (status in ('proposed','confirmed','cancelled','executed','failed')),
  created_at   timestamptz not null default now(),
  executed_at  timestamptz
);

create table toolkit_undo_snapshots (
  id            uuid primary key default uuid_generate_v4(),
  action_log_id uuid references toolkit_action_log(id) on delete cascade,
  before_state  jsonb,
  after_state   jsonb,
  created_at    timestamptz not null default now()
);

create table toolkit_workflows (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  steps       jsonb not null default '[]',
  created_at  timestamptz not null default now(),
  last_run_at timestamptz
);

create table toolkit_feedback (
  id          uuid primary key default uuid_generate_v4(),
  prompt      text,
  response    text,
  rating      text,
  created_at  timestamptz not null default now()
);

create table toolkit_contacts (
  id            uuid primary key default uuid_generate_v4(),
  name          text,
  email         text,
  notes         text,
  last_contact  timestamptz
);

create table toolkit_flow_state (
  chat_id     text primary key,
  flow_name   text not null,
  step_index  integer not null default 0,
  context     jsonb default '{}',
  updated_at  timestamptz not null default now()
);

create table toolkit_oauth_tokens (
  id            uuid primary key default uuid_generate_v4(),
  provider      text not null,
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  created_at    timestamptz not null default now()
);

-- Logs table for the Logs tab
create table toolkit_logs (
  id          uuid primary key default uuid_generate_v4(),
  timestamp   timestamptz not null default now(),
  level       text not null default 'ok',
  source      text not null,
  action      text not null,
  detail      text,
  tokens      integer
);

create index idx_toolkit_logs_ts on toolkit_logs(timestamp desc);
create index idx_toolkit_keys_provider on toolkit_api_keys(provider) where enabled = true;
create index idx_toolkit_action_status on toolkit_action_log(status);

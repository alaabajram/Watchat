-- Daily Hot Seat: Claude creates the show (hosts' character bibles, daily episode packages), Watchat runs it
-- (one session per viewer per episode, real community votes). No AI call per viewer message.

create table hs_settings (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  auto_generate boolean not null default false,
  lead_days int not null default 2 check (lead_days between 1 and 14),
  publish_hour int not null default 7 check (publish_hour between 0 and 23),
  default_host uuid,
  settings jsonb not null default '{}'::jsonb,       -- language, audience, tone, stages, minutes, variations
  topic_queue text not null default '',               -- one topic direction per line, used in order
  live_fallback boolean not null default false,        -- optional AI intent check for unclear typed answers
  updated_at timestamptz not null default now()
);

create table hs_hosts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  name_ar text not null default '',
  name_en text not null default '',
  synopsis text not null default '' check (char_length(synopsis) <= 4000),
  language text not null default 'both' check (language in ('ar', 'en', 'both')),
  bible jsonb,
  image_path text,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, slug)
);

create table hs_episodes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  host_id uuid not null references hs_hosts(id),
  day date not null,
  publish_at timestamptz not null,
  topic_direction text not null default '',
  settings jsonb not null default '{}'::jsonb,
  draft jsonb,
  published jsonb,
  status text not null default 'draft' check (status in ('draft', 'generating', 'review', 'approved', 'archived')),
  version int not null default 0,
  issues jsonb not null default '[]'::jsonb,
  gen_error text,
  gen_started_at timestamptz,
  ai_input_tokens int not null default 0,
  ai_output_tokens int not null default 0,
  ai_model text,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, day)
);
create index hs_episodes_live_idx on hs_episodes (tenant_id, status, publish_at desc);

create table hs_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  episode_id uuid not null references hs_episodes(id) on delete cascade,
  viewer_id uuid not null references viewers(id) on delete cascade,
  version int not null default 1,
  state jsonb not null,
  status text not null default 'active' check (status in ('active', 'done')),
  stage text not null default 'welcome',
  verdict text,
  messages int not null default 0,
  free_text int not null default 0,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (episode_id, viewer_id)
);
create index hs_sessions_episode_idx on hs_sessions (episode_id, status);

create table hs_votes (
  episode_id uuid not null references hs_episodes(id) on delete cascade,
  viewer_id uuid not null references viewers(id) on delete cascade,
  stage_id text not null check (char_length(stage_id) <= 32),
  option_id text not null check (char_length(option_id) <= 32),
  created_at timestamptz not null default now(),
  primary key (episode_id, viewer_id, stage_id)
);
create index hs_votes_episode_idx on hs_votes (episode_id, stage_id, option_id);

alter table hs_settings enable row level security;
alter table hs_hosts enable row level security;
alter table hs_episodes enable row level security;
alter table hs_sessions enable row level security;
alter table hs_votes enable row level security;

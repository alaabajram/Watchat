-- AI Tarot Reader: the team's deck (one picture + optional meaning edits per card), the reader's settings, and each
-- viewer's readings with the server-held shuffled deck, the locked picks, the AI reading and the follow-up chat.

create table if not exists tarot_settings (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  back_path text,
  reader_path text,
  updated_at timestamptz not null default now()
);

create table if not exists tarot_deck (
  tenant_id uuid not null references tenants(id) on delete cascade,
  card_id text not null check (card_id ~ '^(major|cups|swords|wands|pentacles)-[a-z0-9]{2,6}$'),
  image_path text,
  meaning jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, card_id)
);

create table if not exists tarot_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  viewer_id uuid not null references viewers(id) on delete cascade,
  day date not null,
  spread text not null check (spread in ('daily', 'three', 'love', 'career', 'decision', 'celtic', 'custom')),
  variant text,
  size int not null check (size between 1 and 10),
  question text not null default '' check (char_length(question) <= 600),
  clarifier text not null default '' check (char_length(clarifier) <= 600),
  category text not null default 'general',
  lang text not null default 'ar',
  -- The shuffled deck (card + orientation per face-down slot). Server only: never sent to the browser.
  deck jsonb not null,
  shuffles int not null default 1,
  cuts int not null default 0,
  picks jsonb not null default '[]'::jsonb,
  reading jsonb,
  clarifiers jsonb not null default '[]'::jsonb,
  chat jsonb not null default '[]'::jsonb,
  title text,
  ping int not null default 0,
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tarot_sessions_viewer_idx on tarot_sessions (viewer_id, created_at desc);
create index if not exists tarot_sessions_daily_idx on tarot_sessions (viewer_id, day) where spread = 'daily';

alter table tarot_settings enable row level security;
alter table tarot_deck enable row level security;
alter table tarot_sessions enable row level security;

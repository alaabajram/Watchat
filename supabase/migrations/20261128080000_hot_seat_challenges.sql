-- Daily Hot Seat challenges: a viewer who finished today's show shares /hotseat?c=<code>; friends who play it
-- through that link see how well their answers match, and the sharer sees how their friends did.
create table if not exists hs_challenges (
  code text primary key check (code ~ '^[a-z0-9]{6,16}$'),
  tenant_id uuid not null references tenants(id) on delete cascade,
  episode_id uuid not null references hs_episodes(id) on delete cascade,
  viewer_id uuid not null references viewers(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (episode_id, viewer_id)
);
alter table hs_challenges enable row level security;

alter table hs_sessions add column if not exists challenge text references hs_challenges(code) on delete set null;
create index if not exists hs_sessions_challenge_idx on hs_sessions (challenge) where challenge is not null;

-- Tarot: choose first, pay to reveal. A reading opens free (the deck is shuffled and the viewer picks face down);
-- the Ping is charged when they reveal, and card faces are only sent after that (paid_at set).
alter table tarot_sessions add column if not exists paid_at timestamptz;
update tarot_sessions set paid_at = created_at where paid_at is null;
create index if not exists tarot_sessions_paid_idx on tarot_sessions (viewer_id, created_at desc) where paid_at is not null;

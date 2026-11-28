-- Daily Hot Seat: a banner picture per episode, used on the Home / Rooms card while that episode is live.
alter table hs_episodes add column if not exists banner_path text;

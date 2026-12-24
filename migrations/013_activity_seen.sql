-- Lets the inbox count new follows, likes and comments. Everything before now counts as seen.
alter table profiles add column if not exists activity_seen_at timestamptz not null default now();

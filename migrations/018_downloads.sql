-- Who downloaded a free beat. Once per person, so the count is people and not taps.
create table if not exists beat_downloads (
  listing_id text not null references listings(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (listing_id, user_id)
);
create index if not exists beat_downloads_user_idx on beat_downloads (user_id);

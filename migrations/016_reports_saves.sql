-- Reports and "that's my song" requests, saved beats and clips, clip pictures for link previews,
-- and which notifications somebody turned off.
create table if not exists reports (
  id text primary key,
  kind text not null,
  target_id text not null,
  reporter_id text references profiles(id) on delete set null,
  owner_id text references profiles(id) on delete cascade,
  reason text not null default '',
  note text not null default '',
  snapshot text not null default '',
  media_url text,
  link text not null default '',
  contact text not null default '',
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index if not exists reports_once_idx on reports (reporter_id, kind, target_id) where closed_at is null;
create index if not exists reports_open_idx on reports (created_at desc) where closed_at is null;
create index if not exists reports_owner_idx on reports (owner_id);

create table if not exists saved_posts (
  user_id text not null references profiles(id) on delete cascade,
  post_id text not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists saved_posts_post_idx on saved_posts (post_id);

create table if not exists saved_listings (
  user_id text not null references profiles(id) on delete cascade,
  listing_id text not null references listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index if not exists saved_listings_listing_idx on saved_listings (listing_id);

alter table posts add column if not exists cover_url text;
alter table profiles add column if not exists quiet text not null default '';

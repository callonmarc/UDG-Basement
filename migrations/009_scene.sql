alter table profiles add column if not exists banner_url text not null default '';
alter table profiles add column if not exists lat double precision;
alter table profiles add column if not exists lng double precision;
alter table profiles add column if not exists onboarded boolean not null default true;

alter table listings add column if not exists mood text not null default '';

alter table feedback_reviews add column if not exists at_second int;

create table if not exists track_comments (
  id text primary key,
  track_id text not null references feedback_tracks(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  body text not null,
  at_second int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists listing_comments (
  id text primary key,
  listing_id text not null references listings(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  body text not null,
  at_second int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists collab_requests (
  id text primary key,
  from_id text not null references profiles(id) on delete cascade,
  to_id text not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('collab', 'beat')),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (from_id, to_id, kind)
);

create table if not exists shows (
  id text primary key,
  user_id text not null references profiles(id) on delete cascade,
  stage text not null,
  title text not null,
  flyer_url text not null default '',
  city text not null,
  venue text not null default '',
  starts_at timestamptz not null,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create table if not exists show_rsvps (
  show_id text not null references shows(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (show_id, user_id)
);

create index if not exists listing_comments_listing_idx on listing_comments (listing_id, at_second, created_at);
create index if not exists track_comments_track_idx on track_comments (track_id, at_second, created_at);
create index if not exists shows_stage_starts_idx on shows (stage, starts_at);
create index if not exists collab_to_idx on collab_requests (to_id, created_at desc);

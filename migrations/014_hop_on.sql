-- A clip can say which beat it was made on.
alter table posts add column if not exists listing_id text references listings(id) on delete set null;
create index if not exists posts_listing_idx on posts (listing_id, created_at desc) where listing_id is not null;

-- Two versions of a song, and which one people picked.
alter table feedback_tracks add column if not exists second_url text not null default '';
alter table feedback_reviews add column if not exists pick text check (pick in ('first', 'second'));

-- How many seconds of the clip someone got through. 0 means it was never measured.
alter table feedback_listens add column if not exists heard int not null default 0;

-- One beat a week that everyone records on. The week starts Monday, UTC.
create table if not exists cyphers (
  stage text not null,
  week date not null,
  listing_id text not null references listings(id) on delete cascade,
  primary key (stage, week)
);

-- How many times a beat was played each day. Only a count, not who.
create table if not exists beat_plays (
  listing_id text not null references listings(id) on delete cascade,
  day date not null,
  plays int not null default 0,
  primary key (listing_id, day)
);

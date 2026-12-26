-- Finished songs live next to beats and features, so saving, sharing, notes, stats and reports all work on them.
alter table listings drop constraint if exists listings_kind_check;
alter table listings add constraint listings_kind_check check (kind in ('feature', 'beat', 'song'));
alter table listings add column if not exists cover_url text;

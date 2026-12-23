alter table feedback_tracks add column if not exists clip_seconds int not null default 20;
alter table listings add column if not exists preview_start int not null default 0;
alter table listings add column if not exists clip_seconds int not null default 20;

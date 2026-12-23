alter table posts add column if not exists start_second int not null default 0;
alter table posts add column if not exists clip_seconds int;
alter table posts add column if not exists song text not null default '';

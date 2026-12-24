-- Photos, voice notes, shared beats and clips, replies, reactions, typing and mute.
alter table dm_messages add column if not exists kind text not null default 'text';
alter table dm_messages add column if not exists media_url text;
alter table dm_messages add column if not exists seconds integer;
alter table dm_messages add column if not exists peaks text;
alter table dm_messages add column if not exists reply_to text references dm_messages(id) on delete set null;
alter table dm_messages add column if not exists listing_id text references listings(id) on delete set null;
alter table dm_messages add column if not exists post_id text references posts(id) on delete set null;
create index if not exists dm_messages_reply_idx on dm_messages (reply_to) where reply_to is not null;
create index if not exists dm_messages_listing_idx on dm_messages (listing_id) where listing_id is not null;
create index if not exists dm_messages_post_idx on dm_messages (post_id) where post_id is not null;

alter table dm_threads add column if not exists a_typing_at timestamptz;
alter table dm_threads add column if not exists b_typing_at timestamptz;
alter table dm_threads add column if not exists a_muted boolean not null default false;
alter table dm_threads add column if not exists b_muted boolean not null default false;

create table if not exists dm_reactions (
  message_id text not null references dm_messages(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

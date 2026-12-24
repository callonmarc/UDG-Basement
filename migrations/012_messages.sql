alter table inquiries add column if not exists seller_seen_at timestamptz;
alter table inquiries add column if not exists buyer_seen_at timestamptz;
-- Everything from before unread dots existed counts as read.
update inquiries set seller_seen_at = now(), buyer_seen_at = now();

create table if not exists dm_threads (
  id text primary key,
  a_id text not null references profiles(id) on delete cascade,
  b_id text not null references profiles(id) on delete cascade,
  a_seen_at timestamptz,
  b_seen_at timestamptz,
  created_at timestamptz not null default now(),
  check (a_id < b_id),
  unique (a_id, b_id)
);
create index if not exists dm_threads_b_idx on dm_threads (b_id);

create table if not exists dm_messages (
  id text primary key,
  thread_id text not null references dm_threads(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists dm_messages_thread_idx on dm_messages (thread_id, created_at desc);

create table if not exists blocks (
  blocker_id text not null references profiles(id) on delete cascade,
  blocked_id text not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table if not exists push_subscriptions (
  endpoint text primary key,
  user_id text not null references profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

create table if not exists app_settings (
  key text primary key,
  value text not null
);

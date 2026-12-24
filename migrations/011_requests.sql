alter table inquiries add column if not exists status text not null default 'new'
  check (status in ('new', 'accepted', 'paid', 'delivered'));
alter table inquiries add column if not exists status_at timestamptz;

create table if not exists inquiry_messages (
  id text primary key,
  inquiry_id text not null references inquiries(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists inquiry_messages_inquiry_idx on inquiry_messages (inquiry_id, created_at);
create index if not exists inquiries_buyer_idx on inquiries (buyer_id, created_at desc);

alter table accounts add column if not exists is_admin boolean not null default false;
alter table accounts add column if not exists disabled_at timestamptz;

create table if not exists rate_limits (
  key text primary key,
  hits int not null,
  reset_at timestamptz not null
);

create index if not exists rate_limits_reset_idx on rate_limits (reset_at);

-- Only an address somebody proved is theirs gets saved on the account.
alter table accounts add column if not exists email text;
create unique index if not exists accounts_email_idx on accounts (lower(email)) where email is not null;

-- Links that work once: picking a new password, and proving an address. The link itself is never stored.
create table if not exists account_links (
  token_hash text primary key,
  account_id text not null references accounts(id) on delete cascade,
  kind text not null,
  email text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists account_links_account_idx on account_links (account_id);

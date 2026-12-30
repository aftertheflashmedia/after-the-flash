-- Team to-dos (not tied to a client) and payment tracking. Safe to run more than once.
alter table todos alter column board_id drop not null;

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  board_id uuid references boards(id) on delete set null,
  client text not null,              -- kept so history survives a deleted board
  note text not null default '',
  amount numeric(10,2) not null check (amount > 0),
  paid_on date not null,             -- date received, or date expected
  received boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists payments_paid_on on payments (paid_on);
alter table payments enable row level security;  -- no policies: server only

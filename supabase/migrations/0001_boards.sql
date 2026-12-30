-- Boards: one private board per client. No client data in this file.
-- All access goes through the server with the service role key.
-- Row level security is ON with no policies, so the public API sees nothing.

create extension if not exists pgcrypto;

create type board_status as enum ('lead', 'active', 'needs_check', 'delivered');
create type payment_status as enum ('not_invoiced', 'unpaid', 'partly_paid', 'paid', 'unknown');

create table boards (
  id uuid primary key default gen_random_uuid(),
  seed_key text unique,                      -- hash used by the importer to avoid duplicates
  client text not null,
  shoot_type text not null default '',
  status board_status not null default 'lead',
  shoot_date date,
  location text not null default '',
  next_step text not null default '',
  last_discussed text not null default '',   -- short summary of the latest call
  ideas text not null default '',            -- our ideas
  price_text text not null default '',
  payment payment_status not null default 'unknown',
  included text[] not null default '{}',
  notes text not null default '',
  edited_fields text[] not null default '{}',  -- fields a person edited by hand; automation must not overwrite
  client_visible jsonb not null default '{}'::jsonb,  -- per-section flags, all off by default
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table todos (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id) on delete cascade,
  text text not null,
  done boolean not null default false,
  position integer not null default 0,
  due_on date,
  remind_on date,
  client_visible boolean not null default false,
  created_at timestamptz not null default now()
);

create table milestones (               -- the "date frame": shoot, edit, delivery dates
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id) on delete cascade,
  label text not null,
  on_date date not null,
  done boolean not null default false,
  client_visible boolean not null default false
);

create table links (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id) on delete cascade,
  label text not null,
  url text not null,
  position integer not null default 0,
  client_visible boolean not null default false
);

create table inspo (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id) on delete cascade,
  kind text not null check (kind in ('image', 'link')),
  storage_path text,                    -- private bucket path, for images
  url text,                             -- for links
  note text not null default '',
  created_at timestamptz not null default now(),
  client_visible boolean not null default false
);

create table login_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index on todos (board_id, position);
create index on milestones (board_id, on_date);
create index on links (board_id, position);
create index on inspo (board_id, created_at);
create index on login_attempts (ip_hash, attempted_at);
create index on login_attempts (attempted_at);

alter table boards enable row level security;
alter table todos enable row level security;
alter table milestones enable row level security;
alter table links enable row level security;
alter table inspo enable row level security;
alter table login_attempts enable row level security;
-- Intentionally no policies.

-- Private bucket for inspo images.
insert into storage.buckets (id, name, public) values ('inspo', 'inspo', false)
on conflict (id) do nothing;

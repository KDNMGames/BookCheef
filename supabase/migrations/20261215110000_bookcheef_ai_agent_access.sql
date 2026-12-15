create table if not exists public.bookcheef_ai_agents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique,
  permissions jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','revoked')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists bookcheef_ai_agents_status_idx on public.bookcheef_ai_agents(status);
create table if not exists public.bookcheef_ai_agent_logs (
  id bigint generated always as identity primary key,
  agent_id uuid references public.bookcheef_ai_agents(id) on delete set null,
  action text not null,
  resource_type text,
  resource_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bookcheef_ai_agent_logs_agent_date_idx on public.bookcheef_ai_agent_logs(agent_id, created_at desc);
create table if not exists public.bookcheef_ai_book_versions (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  agent_id uuid references public.bookcheef_ai_agents(id) on delete set null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists bookcheef_ai_book_versions_book_date_idx on public.bookcheef_ai_book_versions(book_id, created_at desc);
alter table public.bookcheef_ai_agents enable row level security;
alter table public.bookcheef_ai_agent_logs enable row level security;
alter table public.bookcheef_ai_book_versions enable row level security;
revoke all on public.bookcheef_ai_agents from anon, authenticated;
revoke all on public.bookcheef_ai_agent_logs from anon, authenticated;
revoke all on public.bookcheef_ai_book_versions from anon, authenticated;

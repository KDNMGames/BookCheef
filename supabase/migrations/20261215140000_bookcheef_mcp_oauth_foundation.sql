alter table public.bookcheef_ai_agents
  add column if not exists connect_id uuid default gen_random_uuid();

update public.bookcheef_ai_agents
set connect_id = gen_random_uuid()
where connect_id is null;

alter table public.bookcheef_ai_agents
  alter column connect_id set not null;

create unique index if not exists bookcheef_ai_agents_connect_id_uidx
  on public.bookcheef_ai_agents(connect_id);

create table if not exists public.bookcheef_ai_oauth_clients (
  client_id text primary key,
  client_name text not null,
  redirect_uris jsonb not null default '[]'::jsonb,
  token_endpoint_auth_method text not null default 'none',
  client_id_metadata_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.bookcheef_ai_oauth_requests (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.bookcheef_ai_agents(id) on delete cascade,
  client_id text not null references public.bookcheef_ai_oauth_clients(client_id) on delete cascade,
  redirect_uri text not null,
  response_type text not null default 'code',
  code_challenge text not null,
  code_challenge_method text not null default 'S256',
  state text,
  resource text not null,
  scope text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.bookcheef_ai_oauth_codes (
  code_hash text primary key,
  request_id uuid not null references public.bookcheef_ai_oauth_requests(id) on delete cascade,
  agent_id uuid not null references public.bookcheef_ai_agents(id) on delete cascade,
  client_id text not null references public.bookcheef_ai_oauth_clients(client_id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  resource text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bookcheef_ai_oauth_tokens (
  token_hash text primary key,
  agent_id uuid not null references public.bookcheef_ai_agents(id) on delete cascade,
  client_id text not null references public.bookcheef_ai_oauth_clients(client_id) on delete cascade,
  token_type text not null check (token_type in ('access','refresh')),
  resource text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists bookcheef_ai_oauth_requests_expiry_idx
  on public.bookcheef_ai_oauth_requests(expires_at);
create index if not exists bookcheef_ai_oauth_codes_expiry_idx
  on public.bookcheef_ai_oauth_codes(expires_at);
create index if not exists bookcheef_ai_oauth_tokens_agent_idx
  on public.bookcheef_ai_oauth_tokens(agent_id, token_type, expires_at);

alter table public.bookcheef_ai_oauth_clients enable row level security;
alter table public.bookcheef_ai_oauth_requests enable row level security;
alter table public.bookcheef_ai_oauth_codes enable row level security;
alter table public.bookcheef_ai_oauth_tokens enable row level security;

revoke all on public.bookcheef_ai_oauth_clients from anon, authenticated;
revoke all on public.bookcheef_ai_oauth_requests from anon, authenticated;
revoke all on public.bookcheef_ai_oauth_codes from anon, authenticated;
revoke all on public.bookcheef_ai_oauth_tokens from anon, authenticated;

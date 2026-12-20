create table if not exists public.bookcheef_ai_bridge_codes (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.bookcheef_ai_agents(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists bookcheef_ai_bridge_codes_expiry_idx on public.bookcheef_ai_bridge_codes(expires_at);
create table if not exists public.bookcheef_ai_bridge_tokens (
  token_hash text primary key,
  agent_id uuid not null references public.bookcheef_ai_agents(id) on delete cascade,
  token_type text not null check (token_type in ('access','refresh')),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bookcheef_ai_bridge_tokens_agent_idx on public.bookcheef_ai_bridge_tokens(agent_id, token_type, expires_at);
alter table public.bookcheef_ai_bridge_codes enable row level security;
alter table public.bookcheef_ai_bridge_tokens enable row level security;
revoke all on public.bookcheef_ai_bridge_codes from anon, authenticated;
revoke all on public.bookcheef_ai_bridge_tokens from anon, authenticated;

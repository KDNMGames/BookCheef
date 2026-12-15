alter table public.bookcheef_ai_agents add column if not exists last_connected_at timestamptz;
create index if not exists bookcheef_ai_agents_last_connected_idx on public.bookcheef_ai_agents(last_connected_at desc);

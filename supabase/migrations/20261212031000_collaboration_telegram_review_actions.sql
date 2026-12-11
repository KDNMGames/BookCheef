create table if not exists public.collaboration_telegram_pending_actions(
 chat_id bigint primary key,
 application_type text not null check(application_type in('author','moderator')),
 application_id uuid not null,
 created_at timestamptz not null default now()
);
alter table public.collaboration_telegram_pending_actions enable row level security;
revoke all on public.collaboration_telegram_pending_actions from public,anon,authenticated;

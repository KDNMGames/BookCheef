create table if not exists public.litosphera_control_admins (
  telegram_user_id bigint primary key, username text, display_name text,
  role text not null default 'admin' check (role in ('owner','admin')),
  is_active boolean not null default true, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.litosphera_control_bots (
  bot_key text primary key, username text not null, display_name text not null default '',
  telegram_bot_id bigint, description text not null default '',
  status text not null default 'active' check (status in ('active','paused','retired')),
  created_by bigint, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists litosphera_control_bots_username_uq on public.litosphera_control_bots (lower(username));
create table if not exists public.litosphera_control_bot_access (
  id uuid primary key default gen_random_uuid(),
  bot_key text not null references public.litosphera_control_bots(bot_key) on delete cascade,
  telegram_user_id bigint not null, username text,
  permission text not null default 'viewer' check (permission in ('owner','admin','operator','reviewer','viewer','notifications')),
  is_active boolean not null default true, granted_by bigint,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (bot_key, telegram_user_id)
);
create table if not exists public.litosphera_control_alerts (
  id uuid primary key default gen_random_uuid(), fingerprint text not null unique,
  severity text not null default 'warning' check (severity in ('info','warning','critical')),
  title text not null, body text not null, action_url text, action_steps jsonb not null default '[]'::jsonb,
  source text not null default 'manual', due_at timestamptz,
  status text not null default 'open' check (status in ('open','acknowledged','snoozed','resolved')),
  snoozed_until timestamptz, last_notified_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists litosphera_control_alerts_status_due_idx on public.litosphera_control_alerts(status, due_at);
create table if not exists public.litosphera_control_event_log (
  id bigint generated always as identity primary key, actor_telegram_user_id bigint,
  event_type text not null, target text, details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.litosphera_control_admins enable row level security;
alter table public.litosphera_control_bots enable row level security;
alter table public.litosphera_control_bot_access enable row level security;
alter table public.litosphera_control_alerts enable row level security;
alter table public.litosphera_control_event_log enable row level security;
revoke all on public.litosphera_control_admins from anon, authenticated;
revoke all on public.litosphera_control_bots from anon, authenticated;
revoke all on public.litosphera_control_bot_access from anon, authenticated;
revoke all on public.litosphera_control_alerts from anon, authenticated;
revoke all on public.litosphera_control_event_log from anon, authenticated;
insert into public.litosphera_control_admins (telegram_user_id, display_name, role, is_active)
values (1640407985, 'Главный администратор', 'owner', true)
on conflict (telegram_user_id) do update set role='owner', is_active=true, updated_at=now();
insert into public.litosphera_control_bots (bot_key, username, display_name, telegram_bot_id, description, created_by)
values
('author-certification','LitoSpheraAutorSertification_bot','Сертификация авторов',9232858487,'Заявки и решения по сертификации авторов',1640407985),
('moderator-certification','LitoSpheraModerator_bot','Сертификация модераторов',null,'Заявки и решения по сертификации модераторов',1640407985),
('control-center','LitoSpheraControlBot','Центр управления ЛитоСферой',null,'Центральный бот управления и уведомлений',1640407985)
on conflict (bot_key) do update set username=excluded.username, display_name=excluded.display_name, description=excluded.description, updated_at=now();
insert into public.litosphera_control_bot_access (bot_key,telegram_user_id,permission,granted_by)
values ('author-certification',1640407985,'owner',1640407985),('moderator-certification',1640407985,'owner',1640407985),('control-center',1640407985,'owner',1640407985)
on conflict (bot_key,telegram_user_id) do update set permission='owner',is_active=true,updated_at=now();
alter table public.author_profiles
  add column if not exists page_design jsonb not null default '{}'::jsonb;

alter table public.author_profiles
  add column if not exists wikipedia_url text;

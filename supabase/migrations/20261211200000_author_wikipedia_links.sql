alter table public.author_profiles
  add column if not exists wikipedia_url text;

comment on column public.author_profiles.wikipedia_url is
  'Verified Wikipedia article URL for historical/public authors; null when no reliable article applies.';

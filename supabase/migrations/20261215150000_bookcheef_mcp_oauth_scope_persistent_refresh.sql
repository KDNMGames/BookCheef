alter table public.bookcheef_ai_oauth_codes
  add column if not exists scope text not null default '';

alter table public.bookcheef_ai_oauth_tokens
  add column if not exists scope text not null default '';

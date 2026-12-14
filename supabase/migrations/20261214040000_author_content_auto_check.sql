create table if not exists public.author_content_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('book','profile')),
  checked_payload jsonb not null,
  report jsonb not null,
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);
alter table public.author_content_checks enable row level security;
revoke all on public.author_content_checks from public, anon, authenticated;

alter table public.user_book_submissions
  add column if not exists auto_check_id uuid references public.author_content_checks(id),
  add column if not exists auto_check_status text not null default 'not_run',
  add column if not exists auto_check_report jsonb not null default '{}'::jsonb,
  add column if not exists auto_checked_at timestamptz;

alter table public.author_profile_change_requests
  add column if not exists auto_check_id uuid references public.author_content_checks(id),
  add column if not exists auto_check_status text not null default 'not_run',
  add column if not exists auto_check_report jsonb not null default '{}'::jsonb,
  add column if not exists auto_checked_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='user_book_submissions_auto_check_status_check') then
    alter table public.user_book_submissions add constraint user_book_submissions_auto_check_status_check
      check (auto_check_status in ('not_run','passed','blocked'));
  end if;
  if not exists (select 1 from pg_constraint where conname='author_profile_change_requests_auto_check_status_check') then
    alter table public.author_profile_change_requests add constraint author_profile_change_requests_auto_check_status_check
      check (auto_check_status in ('not_run','passed','blocked'));
  end if;
end $$;

create or replace function public.consume_author_book_auto_check()
returns trigger language plpgsql security definer set search_path='' as $$
declare c public.author_content_checks%rowtype; actual jsonb;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Недопустимый пользователь для автопроверки';
  end if;
  select * into c from public.author_content_checks
   where id=new.auto_check_id and user_id=auth.uid() and target_type='book' and consumed_at is null
   for update;
  if not found then raise exception 'Автопроверка книги не пройдена или уже использована'; end if;
  actual:=jsonb_build_object(
    'title',new.title,'description',new.description,'cover_url',new.cover_url,'category',new.category,
    'age',new.age,'genre',new.genre,'series',new.series,'is_free',new.is_free,'is_interactive',new.is_interactive,
    'book_content',new.book_content,'interactive_content',new.interactive_content,'reader_questions',new.reader_questions,
    'search_tags',to_jsonb(new.search_tags),'book_file_path',new.book_file_path,'book_file_name',new.book_file_name,
    'book_file_type',new.book_file_type,'book_file_storage',new.book_file_storage,'book_file_size',new.book_file_size
  );
  if actual is distinct from c.checked_payload then raise exception 'Данные книги изменились после автопроверки. Запусти проверку повторно.'; end if;
  update public.author_content_checks set consumed_at=now() where id=c.id;
  new.auto_check_status:='passed'; new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $$;
revoke all on function public.consume_author_book_auto_check() from public,anon,authenticated;
drop trigger if exists zz_consume_author_book_auto_check on public.user_book_submissions;
create trigger zz_consume_author_book_auto_check before insert on public.user_book_submissions
for each row execute function public.consume_author_book_auto_check();

create or replace function public.consume_author_profile_auto_check()
returns trigger language plpgsql security definer set search_path='' as $$
declare c public.author_content_checks%rowtype;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Недопустимый пользователь для автопроверки профиля';
  end if;
  select * into c from public.author_content_checks
   where id=new.auto_check_id and user_id=auth.uid() and target_type='profile' and consumed_at is null
   for update;
  if not found then raise exception 'Автопроверка страницы автора не пройдена или уже использована'; end if;
  if new.proposed_changes is distinct from c.checked_payload then
    raise exception 'Данные страницы автора изменились после автопроверки. Запусти проверку повторно.';
  end if;
  update public.author_content_checks set consumed_at=now() where id=c.id;
  new.auto_check_status:='passed'; new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $$;
revoke all on function public.consume_author_profile_auto_check() from public,anon,authenticated;
drop trigger if exists zz_consume_author_profile_auto_check on public.author_profile_change_requests;
create trigger zz_consume_author_profile_auto_check before insert on public.author_profile_change_requests
for each row execute function public.consume_author_profile_auto_check();

notify pgrst,'reload schema';

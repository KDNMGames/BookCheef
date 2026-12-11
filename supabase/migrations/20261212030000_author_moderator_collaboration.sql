-- LitoSphera author/moderator collaboration workflow.
-- Schema applied and verified against project wendffewxxmnaglfksfg.
alter table public.author_applications
  add column if not exists photo_url text not null default '',
  add column if not exists telegram_username text not null default '';
alter table public.author_profiles
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null,
  add column if not exists is_public boolean not null default true;

create table if not exists public.user_collaboration_roles(
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in('author','moderator')),
 granted_at timestamptz not null default now(),
 granted_by uuid references auth.users(id) on delete set null,
 primary key(user_id,role)
);
alter table public.user_collaboration_roles enable row level security;
revoke all on public.user_collaboration_roles from public,anon,authenticated;
grant select on public.user_collaboration_roles to authenticated;
drop policy if exists "Users read own collaboration roles" on public.user_collaboration_roles;
drop policy if exists "Admins manage collaboration roles" on public.user_collaboration_roles;
drop policy if exists "Users read own moderator applications" on public.moderator_applications;
drop policy if exists "Users submit moderator applications" on public.moderator_applications;
drop policy if exists "Admins review moderator applications" on public.moderator_applications;
drop policy if exists "Authors read own book submissions" on public.user_book_submissions;
drop policy if exists "Authors submit book versions" on public.user_book_submissions;
drop policy if exists "Admins review user book submissions" on public.user_book_submissions;
drop policy if exists "Public can read published author profiles" on public.author_profiles;
drop policy if exists "Authors moderators and admins delete book reviews" on public.book_reviews;
create policy "Users read own collaboration roles" on public.user_collaboration_roles
 for select to authenticated using(user_id=(select auth.uid()) or public.is_bookcheef_admin());
create policy "Admins manage collaboration roles" on public.user_collaboration_roles
 for all to authenticated using(public.is_bookcheef_admin()) with check(public.is_bookcheef_admin());

create table if not exists public.moderator_applications(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null check(char_length(btrim(full_name)) between 2 and 120),
 profile_photo_url text not null default '',
 about text not null check(char_length(btrim(about)) between 20 and 4000),
 telegram_username text not null check(char_length(btrim(telegram_username)) between 3 and 64),
 work_email text not null check(char_length(btrim(work_email)) between 5 and 254),
 reviews_count integer not null default 0, read_books_count integer not null default 0, ratings_count integer not null default 0,
 review_export_text text not null default '',
 status text not null default 'pending' check(status in('pending','reviewing','approved','rejected')),
 moderator_note text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists moderator_applications_user_created_idx on public.moderator_applications(user_id,created_at desc);
create index if not exists moderator_applications_status_created_idx on public.moderator_applications(status,created_at desc);
create unique index if not exists moderator_applications_one_active_per_user on public.moderator_applications(user_id) where status in('pending','reviewing');
alter table public.moderator_applications enable row level security;
revoke all on public.moderator_applications from public,anon,authenticated;
grant select,insert,update on public.moderator_applications to authenticated;
create policy "Users read own moderator applications" on public.moderator_applications
 for select to authenticated using(user_id=(select auth.uid()) or public.is_bookcheef_admin());
create policy "Users submit moderator applications" on public.moderator_applications
 for insert to authenticated with check(user_id=(select auth.uid()) and reviews_count=0 and read_books_count=0 and ratings_count=0 and review_export_text='' and status='pending' and moderator_note='');
create policy "Admins review moderator applications" on public.moderator_applications
 for update to authenticated using(public.is_bookcheef_admin()) with check(public.is_bookcheef_admin());

create or replace function public.get_my_moderator_eligibility()
returns table(eligible boolean,reviews_count bigint,read_books_count bigint,ratings_count bigint)
language sql stable security invoker set search_path='' as $$
 select (x.reviews_count>=100 and x.read_books_count>=200 and x.ratings_count>=100),x.reviews_count,x.read_books_count,x.ratings_count
 from (
  select
   (select count(*) from public.book_reviews r where r.user_id=(select auth.uid()) and coalesce(r.is_automated,false)=false) reviews_count,
   (select count(distinct h.book_id) from public.user_reading_history h where h.user_id=(select auth.uid())) read_books_count,
   (select count(*) from public.book_ratings br where br.user_id=(select auth.uid())) ratings_count
 ) x
$$;
revoke all on function public.get_my_moderator_eligibility() from public,anon;
grant execute on function public.get_my_moderator_eligibility() to authenticated;

create table if not exists public.user_book_submissions(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 300),description text not null default '',cover_url text not null default '',
 category text not null default 'Книги',age text not null default '',genre text not null default '',series text not null default '',
 is_free boolean not null default true,is_interactive boolean not null default false,book_content text not null default '',
 interactive_content jsonb,reader_questions jsonb not null default '[]'::jsonb,search_tags text[] not null default '{}',
 version_hash text not null,status text not null default 'pending' check(status in('pending','rejected','approved')),
 moderator_note text not null default '',published_book_id uuid references public.books(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),reviewed_at timestamptz
);
create index if not exists user_book_submissions_user_created_idx on public.user_book_submissions(user_id,created_at desc);
create index if not exists user_book_submissions_status_created_idx on public.user_book_submissions(status,created_at desc);
create unique index if not exists user_book_submissions_no_duplicate_version on public.user_book_submissions(user_id,version_hash);
create unique index if not exists user_book_submissions_one_pending_per_user on public.user_book_submissions(user_id) where status='pending';
alter table public.user_book_submissions enable row level security;
revoke all on public.user_book_submissions from public,anon,authenticated;
grant select,insert,update on public.user_book_submissions to authenticated;
create policy "Authors read own book submissions" on public.user_book_submissions
 for select to authenticated using(user_id=(select auth.uid()) or public.is_bookcheef_admin());
create policy "Authors submit book versions" on public.user_book_submissions
 for insert to authenticated with check(user_id=(select auth.uid()) and status='pending' and moderator_note='' and published_book_id is null and reviewed_at is null and exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='author'));
create policy "Admins review user book submissions" on public.user_book_submissions
 for update to authenticated using(public.is_bookcheef_admin()) with check(public.is_bookcheef_admin());

update public.author_profiles set is_public=true where owner_user_id is null;
drop policy if exists "Public can read author profiles" on public.author_profiles;
create policy "Public can read published author profiles" on public.author_profiles
 for select to anon,authenticated using(is_public=true or owner_user_id=(select auth.uid()) or public.is_bookcheef_admin());
drop policy if exists "Authors and admins delete book reviews" on public.book_reviews;
create policy "Authors moderators and admins delete book reviews" on public.book_reviews
 for delete to authenticated using(user_id=(select auth.uid()) or public.is_bookcheef_admin() or exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='moderator'));

create or replace function public.handle_author_application_approval()
returns trigger language plpgsql security definer set search_path='' as $$
declare chosen_name text;
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  insert into public.user_collaboration_roles(user_id,role) values(new.user_id,'author') on conflict(user_id,role) do nothing;
  chosen_name:=btrim(new.pen_name);
  if exists(select 1 from public.author_profiles p where p.author_name=chosen_name and p.owner_user_id is distinct from new.user_id) then
   chosen_name:=left(chosen_name,75)||' · '||left(replace(new.user_id::text,'-',''),8);
  end if;
  insert into public.author_profiles(author_name,photo_url,bio,style,genres,themes,audience,profile_type,notes,owner_user_id,is_public)
  values(chosen_name,coalesce(new.photo_url,''),new.about,new.experience,new.genres,'{}','','real','',new.user_id,false)
  on conflict(author_name) do update set photo_url=excluded.photo_url,bio=excluded.bio,style=excluded.style,genres=excluded.genres,owner_user_id=excluded.owner_user_id,is_public=false,updated_at=now()
  where public.author_profiles.owner_user_id=new.user_id;
 end if; return new;
end $$;
revoke all on function public.handle_author_application_approval() from public,anon,authenticated;
drop trigger if exists author_application_approval_role on public.author_applications;
create trigger author_application_approval_role after update of status on public.author_applications for each row execute function public.handle_author_application_approval();

create or replace function public.handle_moderator_application_approval()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  insert into public.user_collaboration_roles(user_id,role,granted_by) values(new.user_id,'moderator',auth.uid()) on conflict(user_id,role) do nothing;
 end if; return new;
end $$;
revoke all on function public.handle_moderator_application_approval() from public,anon,authenticated;
drop trigger if exists moderator_application_approval_role on public.moderator_applications;
create trigger moderator_application_approval_role after update of status on public.moderator_applications for each row execute function public.handle_moderator_application_approval();

create or replace function public.handle_user_book_submission_review()
returns trigger language plpgsql security definer set search_path='' as $$
declare author_label text; new_book_id uuid;
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  select p.author_name into author_label from public.author_profiles p where p.owner_user_id=new.user_id order by p.updated_at desc limit 1;
  if author_label is null then raise exception 'Профиль автора не найден'; end if;
  insert into public.books(title,category,description,cover_url,buy_url,author,age,genre,series,is_free,book_content,interactive_content,is_interactive,reader_questions,search_tags,is_hidden)
  values(new.title,new.category,new.description,new.cover_url,'',author_label,new.age,new.genre,new.series,new.is_free,new.book_content,new.interactive_content,new.is_interactive,new.reader_questions,new.search_tags,false)
  returning id into new_book_id;
  update public.user_book_submissions set published_book_id=new_book_id,reviewed_at=now(),updated_at=now() where id=new.id;
  update public.author_profiles set is_public=true,updated_at=now() where owner_user_id=new.user_id;
 elsif new.status='rejected' and old.status is distinct from 'rejected' then new.reviewed_at:=now();
 end if; return new;
end $$;
revoke all on function public.handle_user_book_submission_review() from public,anon,authenticated;
drop trigger if exists user_book_submission_publish on public.user_book_submissions;
create trigger user_book_submission_publish after update of status on public.user_book_submissions for each row execute function public.handle_user_book_submission_review();

-- Counts and export are calculated server-side; client-supplied values are ignored.
drop policy if exists "Users submit moderator applications" on public.moderator_applications;
create policy "Users submit moderator applications" on public.moderator_applications
 for insert to authenticated with check(user_id=(select auth.uid()) and status='pending' and moderator_note='');
create or replace function public.prepare_moderator_application()
returns trigger language plpgsql security definer set search_path='' as $function$
declare uid uuid:=auth.uid();
begin
 if uid is null or new.user_id<>uid then raise exception 'Недопустимый пользователь'; end if;
 select count(*) into new.reviews_count from public.book_reviews r where r.user_id=uid and coalesce(r.is_automated,false)=false;
 select count(distinct h.book_id) into new.read_books_count from public.user_reading_history h where h.user_id=uid;
 select count(*) into new.ratings_count from public.book_ratings br where br.user_id=uid;
 if new.reviews_count<100 or new.read_books_count<200 or new.ratings_count<100 then raise exception 'Пока что вы не подходите на должность модератора'; end if;
 select coalesce(string_agg(b.title||' — '||r.body,E'\\n' order by r.created_at),'') into new.review_export_text
 from public.book_reviews r join public.books b on b.id=r.book_id where r.user_id=uid and coalesce(r.is_automated,false)=false;
 new.updated_at:=now(); return new;
end $function$;
revoke all on function public.prepare_moderator_application() from public,anon,authenticated;
drop trigger if exists prepare_moderator_application_before_insert on public.moderator_applications;
create trigger prepare_moderator_application_before_insert before insert on public.moderator_applications
 for each row execute function public.prepare_moderator_application();

notify pgrst,'reload schema';

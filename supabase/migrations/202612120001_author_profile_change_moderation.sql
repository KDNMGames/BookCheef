-- Author-owned profile changes must be reviewed before publication.
create table if not exists public.author_profile_change_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 profile_author_name text not null,
 proposed_changes jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 moderator_note text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id)
);
alter table public.author_profile_change_requests drop constraint if exists author_profile_change_requests_profile_author_name_fkey;
create unique index if not exists author_profile_change_requests_one_pending_per_user
 on public.author_profile_change_requests(user_id) where status='pending';
create index if not exists author_profile_change_requests_status_created
 on public.author_profile_change_requests(status,created_at desc);
alter table public.author_profile_change_requests enable row level security;
drop policy if exists "Authors read own profile change requests" on public.author_profile_change_requests;
create policy "Authors read own profile change requests" on public.author_profile_change_requests
 for select to authenticated using(user_id=(select auth.uid()) or public.is_bookcheef_admin()
 or exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='moderator'));
drop policy if exists "Authors submit own profile change requests" on public.author_profile_change_requests;
create policy "Authors submit own profile change requests" on public.author_profile_change_requests
 for insert to authenticated with check(
 user_id=(select auth.uid())
 and exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='author')
 and exists(select 1 from public.author_profiles p where p.author_name=profile_author_name and p.owner_user_id=(select auth.uid()))
 and status='pending' and moderator_note='' and reviewed_at is null and reviewed_by is null
);
drop policy if exists "Moderators review author profile changes" on public.author_profile_change_requests;
create policy "Moderators review author profile changes" on public.author_profile_change_requests
 for update to authenticated using(public.is_bookcheef_admin() or exists(
 select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='moderator'
 )) with check(public.is_bookcheef_admin() or exists(
 select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='moderator'
 ));
grant select,insert,update on public.author_profile_change_requests to authenticated;

create or replace function public.apply_author_profile_change_request()
returns trigger language plpgsql security definer set search_path=''
as $$
declare p public.author_profiles%rowtype;
 old_name text;
 new_name text;
 allowed_keys text[]:=array['author_name','photo_url','bio','style','genres','themes','audience'];
begin
 if new.user_id is distinct from old.user_id
 or new.profile_author_name is distinct from old.profile_author_name
 or new.proposed_changes is distinct from old.proposed_changes
 or new.created_at is distinct from old.created_at then
   raise exception 'Содержимое заявки нельзя менять после отправки';
 end if;
 if old.status<>'pending' or new.status not in ('approved','rejected') then
   raise exception 'Заявка уже обработана или выбран недопустимый статус';
 end if;
 if auth.uid()=new.user_id then
   raise exception 'Нельзя модерировать собственную заявку';
 end if;
 if new.status='approved' then
   select * into p from public.author_profiles where author_name=new.profile_author_name and owner_user_id=new.user_id for update;
   if not found then raise exception 'Профиль автора не найден или не принадлежит пользователю'; end if;
   if jsonb_typeof(new.proposed_changes)<>'object' then raise exception 'Некорректные данные профиля'; end if;
   if exists(select 1 from jsonb_object_keys(new.proposed_changes) as keys(k) where not (k=any(allowed_keys))) then raise exception 'Запрошены недопустимые поля профиля'; end if;
   old_name:=p.author_name;
   new_name:=coalesce(nullif(btrim(new.proposed_changes->>'author_name'),''),p.author_name);
   if length(new_name)>100 then raise exception 'Имя автора слишком длинное'; end if;
   if new_name is distinct from old_name and exists(select 1 from public.author_profiles x where x.author_name=new_name and x.author_name<>p.author_name) then raise exception 'Такое имя автора уже занято'; end if;
   update public.author_profiles set author_name=new_name,photo_url=coalesce(new.proposed_changes->>'photo_url',photo_url),bio=coalesce(new.proposed_changes->>'bio',bio),style=coalesce(new.proposed_changes->>'style',style),genres=case when new.proposed_changes ? 'genres' then array(select jsonb_array_elements_text(new.proposed_changes->'genres')) else genres end,themes=case when new.proposed_changes ? 'themes' then array(select jsonb_array_elements_text(new.proposed_changes->'themes')) else themes end,audience=coalesce(new.proposed_changes->>'audience',audience),updated_at=now() where author_name=p.author_name;
   if new_name is distinct from old_name then
     update public.books set author=new_name where author=old_name and id in (select published_book_id from public.user_book_submissions where user_id=new.user_id and published_book_id is not null);
   end if;
 elsif new.status='rejected' then
   if length(btrim(new.moderator_note))=0 then raise exception 'Для отказа укажи причину'; end if;
 end if;
 new.reviewed_at:=now();
 new.reviewed_by:=auth.uid();
 new.updated_at:=now();
 return new;
end $$;
drop trigger if exists trg_apply_author_profile_change_request on public.author_profile_change_requests;
create trigger trg_apply_author_profile_change_request
 before update of status on public.author_profile_change_requests
 for each row execute function public.apply_author_profile_change_request();

drop policy if exists "Authors upload own author profile images" on storage.objects;
create policy "Authors upload own author profile images" on storage.objects
 for insert to authenticated with check (
  bucket_id='gallery'
  and (storage.foldername(name))[1]=('authors-'||(select auth.uid())::text)
  and exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='author')
 );

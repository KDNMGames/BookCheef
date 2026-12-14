-- Store new author publication files in the private GitHub content repository.
alter table public.books
  add column if not exists book_file_storage text,
  add column if not exists book_file_size bigint;

alter table public.user_book_submissions
  add column if not exists book_file_path text,
  add column if not exists book_file_name text,
  add column if not exists book_file_type text,
  add column if not exists book_file_storage text,
  add column if not exists book_file_size bigint;

update public.books
set book_file_storage = case when book_file_path is not null then 'supabase' else null end
where book_file_storage is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='books_book_file_storage_check') then
    alter table public.books add constraint books_book_file_storage_check
      check (book_file_storage is null or book_file_storage in ('supabase','github'));
  end if;
  if not exists (select 1 from pg_constraint where conname='user_book_submissions_book_file_storage_check') then
    alter table public.user_book_submissions add constraint user_book_submissions_book_file_storage_check
      check (book_file_storage is null or book_file_storage in ('supabase','github'));
  end if;
  if not exists (select 1 from pg_constraint where conname='user_book_submissions_book_file_size_check') then
    alter table public.user_book_submissions add constraint user_book_submissions_book_file_size_check
      check (book_file_size is null or book_file_size between 1 and 10485760);
  end if;
end $$;

create or replace function public.prepare_user_book_submission()
returns trigger language plpgsql security invoker set search_path='' as $function$
begin
 if auth.uid() is null or new.user_id<>(select auth.uid()) then
   raise exception 'Недопустимый пользователь';
 end if;
 if not exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='author') then
   raise exception 'Только автор может отправлять книги';
 end if;

 -- Ordinary authors can never submit paid/Pro publications.
 new.is_free := true;
 new.book_file_url := null;
 if new.book_file_path is not null then
   if new.book_file_storage <> 'github'
      or new.book_file_path not like 'book-files/authors/' || new.user_id::text || '/%'
      or new.book_file_type not in ('docx','pdf','json')
      or new.book_file_size is null
      or new.book_file_size < 1
      or new.book_file_size > 10485760 then
     raise exception 'Файл автора должен пройти проверку и храниться в GitHub.';
   end if;
 else
   new.book_file_name := null;
   new.book_file_type := null;
   new.book_file_storage := null;
   new.book_file_size := null;
 end if;

 new.version_hash:=md5(concat_ws('|',
   coalesce(new.title,''),coalesce(new.description,''),coalesce(new.cover_url,''),coalesce(new.category,''),
   coalesce(new.age,''),coalesce(new.genre,''),coalesce(new.series,''),coalesce(new.is_free::text,''),
   coalesce(new.is_interactive::text,''),coalesce(new.book_content,''),coalesce(new.interactive_content::text,''),
   coalesce(new.reader_questions::text,''),coalesce(array_to_string(new.search_tags,','),''),
   coalesce(new.book_file_path,''),coalesce(new.book_file_name,''),coalesce(new.book_file_type,''),
   coalesce(new.book_file_storage,''),coalesce(new.book_file_size::text,'')
  ));
 new.status:='pending';
 new.moderator_note:='';
 new.published_book_id:=null;
 new.reviewed_at:=null;
 new.updated_at:=now();
 return new;
end $function$;
revoke all on function public.prepare_user_book_submission() from public,anon,authenticated;
drop trigger if exists prepare_user_book_submission_before_insert on public.user_book_submissions;
create trigger prepare_user_book_submission_before_insert before insert on public.user_book_submissions
for each row execute function public.prepare_user_book_submission();

create or replace function public.handle_user_book_submission_review()
returns trigger language plpgsql security definer set search_path='' as $$
declare author_label text; new_book_id uuid;
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  select p.author_name into author_label
  from public.author_profiles p
  where p.owner_user_id=new.user_id
  order by p.updated_at desc limit 1;
  if author_label is null then raise exception 'Профиль автора не найден'; end if;

  insert into public.books(
    title,category,description,cover_url,buy_url,author,age,genre,series,is_free,
    book_content,interactive_content,is_interactive,reader_questions,search_tags,is_hidden,
    book_file_path,book_file_name,book_file_type,book_file_storage,book_file_size
  )
  values(
    new.title,new.category,new.description,new.cover_url,'',author_label,new.age,new.genre,new.series,true,
    new.book_content,new.interactive_content,new.is_interactive,new.reader_questions,new.search_tags,false,
    new.book_file_path,new.book_file_name,new.book_file_type,new.book_file_storage,new.book_file_size
  )
  returning id into new_book_id;

  update public.user_book_submissions
  set published_book_id=new_book_id,reviewed_at=now(),updated_at=now()
  where id=new.id;
  update public.author_profiles set is_public=true,updated_at=now() where owner_user_id=new.user_id;
 elsif new.status='rejected' and old.status is distinct from 'rejected' then
  new.reviewed_at:=now();
 end if;
 return new;
end $$;
revoke all on function public.handle_user_book_submission_review() from public,anon,authenticated;
drop trigger if exists user_book_submission_publish on public.user_book_submissions;
create trigger user_book_submission_publish after update of status on public.user_book_submissions
for each row execute function public.handle_user_book_submission_review();

notify pgrst,'reload schema';

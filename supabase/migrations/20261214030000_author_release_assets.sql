-- Release asset IDs are private GitHub storage references, scoped to the submitting author.
create or replace function public.prepare_user_book_submission()
returns trigger language plpgsql security invoker set search_path='' as $function$
begin
 if auth.uid() is null or new.user_id<>(select auth.uid()) then raise exception 'Недопустимый пользователь'; end if;
 if not exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='author') then raise exception 'Только автор может отправлять книги'; end if;
 new.is_free := true;
 if new.book_file_path is not null then
   if new.book_file_storage is distinct from 'github'
      or new.book_file_path not like 'release-assets/' || new.user_id::text || '/%'
      or new.book_file_type is null
      or new.book_file_type not in ('docx','pdf','json')
      or new.book_file_size is null or new.book_file_size < 1 or new.book_file_size > 10485760 then
     raise exception 'Файл автора должен пройти проверку и храниться в GitHub.';
   end if;
 else
   new.book_file_name := null; new.book_file_type := null; new.book_file_storage := null; new.book_file_size := null;
 end if;
 new.version_hash:=md5(concat_ws('|',coalesce(new.title,''),coalesce(new.description,''),coalesce(new.cover_url,''),coalesce(new.category,''),coalesce(new.age,''),coalesce(new.genre,''),coalesce(new.series,''),coalesce(new.is_free::text,''),coalesce(new.is_interactive::text,''),coalesce(new.book_content,''),coalesce(new.interactive_content::text,''),coalesce(new.reader_questions::text,''),coalesce(array_to_string(new.search_tags,','),''),coalesce(new.book_file_path,''),coalesce(new.book_file_name,''),coalesce(new.book_file_type,''),coalesce(new.book_file_storage,''),coalesce(new.book_file_size::text,'')));
 new.status:='pending'; new.moderator_note:=''; new.published_book_id:=null; new.reviewed_at:=null; new.updated_at:=now();
 return new;
end $function$;
revoke all on function public.prepare_user_book_submission() from public,anon,authenticated;
notify pgrst,'reload schema';

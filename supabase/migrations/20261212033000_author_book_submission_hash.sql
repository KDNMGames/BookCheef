create or replace function public.prepare_user_book_submission()
returns trigger language plpgsql security invoker set search_path='' as $function$
begin
 if auth.uid() is null or new.user_id<>(select auth.uid()) then raise exception 'Недопустимый пользователь'; end if;
 if not exists(select 1 from public.user_collaboration_roles r where r.user_id=(select auth.uid()) and r.role='author') then raise exception 'Только автор может отправлять книги'; end if;
 new.version_hash:=md5(concat_ws('|',
   coalesce(new.title,''),coalesce(new.description,''),coalesce(new.cover_url,''),coalesce(new.category,''),
   coalesce(new.age,''),coalesce(new.genre,''),coalesce(new.series,''),coalesce(new.is_free::text,''),
   coalesce(new.is_interactive::text,''),coalesce(new.book_content,''),coalesce(new.interactive_content::text,''),
   coalesce(new.reader_questions::text,''),coalesce(array_to_string(new.search_tags,','),'')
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
notify pgrst,'reload schema';
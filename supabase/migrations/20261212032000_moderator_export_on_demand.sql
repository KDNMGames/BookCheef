create or replace function public.prepare_moderator_application()
returns trigger language plpgsql security definer set search_path='' as $function$
declare uid uuid:=auth.uid();
begin
 if uid is null or new.user_id<>uid then raise exception 'Недопустимый пользователь'; end if;
 select count(*) into new.reviews_count from public.book_reviews r where r.user_id=uid and coalesce(r.is_automated,false)=false;
 select count(distinct h.book_id) into new.read_books_count from public.user_reading_history h where h.user_id=uid;
 select count(*) into new.ratings_count from public.book_ratings br where br.user_id=uid;
 if new.reviews_count<100 or new.read_books_count<200 or new.ratings_count<100 then raise exception 'Пока что вы не подходите на должность модератора'; end if;
 new.review_export_text:='';
 new.updated_at:=now();
 return new;
end $function$;
notify pgrst,'reload schema';
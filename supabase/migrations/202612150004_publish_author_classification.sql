create or replace function public.handle_user_book_submission_review()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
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
    book_file_path,book_file_name,book_file_type,book_file_storage,book_file_size,
    subgenre,classification_tags,classification_summary,classification_reason,
    classification_confidence,similar_book_ids,classification_status,classification_version,classification_updated_at
  )
  values(
    new.title,new.category,new.description,new.cover_url,'',author_label,new.age,new.genre,new.series,true,
    new.book_content,new.interactive_content,new.is_interactive,new.reader_questions,new.search_tags,false,
    new.book_file_path,new.book_file_name,new.book_file_type,new.book_file_storage,new.book_file_size,
    new.subgenre,new.classification_tags,new.classification_summary,new.classification_reason,
    new.classification_confidence,new.similar_book_ids,new.classification_status,new.classification_version,now()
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
end $function$;
revoke all on function public.handle_user_book_submission_review() from public,anon,authenticated;
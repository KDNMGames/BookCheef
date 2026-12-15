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
    'search_tags',to_jsonb(new.search_tags),'subgenre',new.subgenre,
    'classification_tags',to_jsonb(new.classification_tags),
    'classification_summary',new.classification_summary,'classification_reason',new.classification_reason,
    'classification_confidence',new.classification_confidence,'similar_book_ids',new.similar_book_ids,
    'classification_status',new.classification_status,'classification_version',new.classification_version,
    'classification_updated_at',new.classification_updated_at,
    'book_file_path',new.book_file_path,'book_file_name',new.book_file_name,
    'book_file_type',new.book_file_type,'book_file_storage',new.book_file_storage,'book_file_size',new.book_file_size
  );
  if actual is distinct from c.checked_payload then
    raise exception 'Данные книги изменились после автопроверки. Запусти проверку повторно.';
  end if;
  update public.author_content_checks set consumed_at=now() where id=c.id;
  new.auto_check_status:='passed'; new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $$;
revoke all on function public.consume_author_book_auto_check() from public,anon,authenticated;
notify pgrst,'reload schema';
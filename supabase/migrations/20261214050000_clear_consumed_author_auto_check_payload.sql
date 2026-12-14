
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
  update public.author_content_checks set consumed_at=now(),checked_payload='{}'::jsonb where id=c.id;
  new.auto_check_status:='passed'; new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $$;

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
  update public.author_content_checks set consumed_at=now(),checked_payload='{}'::jsonb where id=c.id;
  new.auto_check_status:='passed'; new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $$;

revoke all on function public.consume_author_book_auto_check() from public,anon,authenticated;
revoke all on function public.consume_author_profile_auto_check() from public,anon,authenticated;

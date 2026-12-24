ALTER TABLE public.user_book_submissions
  DROP CONSTRAINT IF EXISTS user_book_submissions_auto_check_status_check;
ALTER TABLE public.user_book_submissions
  ADD CONSTRAINT user_book_submissions_auto_check_status_check
  CHECK (auto_check_status = ANY (ARRAY['not_run'::text, 'passed'::text, 'blocked'::text, 'manual_review'::text]));

ALTER TABLE public.author_profile_change_requests
  DROP CONSTRAINT IF EXISTS author_profile_change_requests_auto_check_status_check;
ALTER TABLE public.author_profile_change_requests
  ADD CONSTRAINT author_profile_change_requests_auto_check_status_check
  CHECK (auto_check_status = ANY (ARRAY['not_run'::text, 'passed'::text, 'blocked'::text, 'manual_review'::text]));

CREATE OR REPLACE FUNCTION public.consume_author_book_auto_check()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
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
    'book_file_path',new.book_file_path,'book_file_name',new.book_file_name,
    'book_file_type',new.book_file_type,'book_file_storage',new.book_file_storage,'book_file_size',new.book_file_size
  );
  if actual is distinct from c.checked_payload then
    raise exception 'Данные книги изменились после автопроверки. Запусти проверку повторно.';
  end if;
  update public.author_content_checks set consumed_at=now() where id=c.id;
  new.auto_check_status:=case when coalesce((c.report->>'manual_review_required')::boolean,false) then 'manual_review' else 'passed' end;
  new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.consume_author_profile_auto_check()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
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
  new.auto_check_status:=case when coalesce((c.report->>'manual_review_required')::boolean,false) then 'manual_review' else 'passed' end;
  new.auto_check_report:=c.report; new.auto_checked_at:=c.created_at;
  return new;
end $function$;

NOTIFY pgrst, 'reload schema';

-- Author collaboration applications and server-side moderation.
create table if not exists public.author_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
 pen_name text not null check (char_length(btrim(pen_name)) between 2 and 100),
 email text not null,
 genres text[] not null default '{}',
 experience text not null default '',
 about text not null check (char_length(btrim(about)) between 20 and 5000),
 sample_text text not null default '',
 sample_links text not null default '',
 contacts text not null default '',
 moderation_status text not null default 'clean' check (moderation_status in ('clean','censored')),
 status text not null default 'pending' check (status in ('pending','reviewing','approved','rejected')),
 moderator_note text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists author_applications_user_created_idx on public.author_applications(user_id,created_at desc);
create index if not exists author_applications_status_created_idx on public.author_applications(status,created_at desc);
create unique index if not exists author_applications_one_pending_per_user on public.author_applications(user_id) where status in ('pending','reviewing');
alter table public.author_applications enable row level security;
revoke all on public.author_applications from public, anon, authenticated;
grant select,insert,update on public.author_applications to authenticated;
drop policy if exists "Users read own author applications" on public.author_applications;
create policy "Users read own author applications" on public.author_applications for select to authenticated using (user_id=(select auth.uid()) or public.is_bookcheef_admin());
drop policy if exists "Users submit own author applications" on public.author_applications;
create policy "Users submit own author applications" on public.author_applications for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists "Admins update author applications" on public.author_applications;
create policy "Admins update author applications" on public.author_applications for update to authenticated using (public.is_bookcheef_admin()) with check (public.is_bookcheef_admin());

create or replace function public.moderate_author_application()
returns trigger language plpgsql set search_path = '' as $$
declare
 bad text[] := array[
 'хуй[а-яё]*','ху[яеиюй][а-яё]*','пизд[а-яё]*','ёб[а-яё]*','еб[а-яё]*','заеб[а-яё]*','наеб[а-яё]*','выеб[а-яё]*','уеб[а-яё]*','отъеб[а-яё]*','отеб[а-яё]*','проеб[а-яё]*','бля[а-яё]*','бляд[а-яё]*','муд[а-яё]*','гандон[а-яё]*','залуп[а-яё]*','сук[аи][а-яё]*','нах[уи][йяею][а-яё]*','пох[уи][йяею][а-яё]*','дерьм[а-яё]*','говн[а-яё]*','сран[а-яё]*','жоп[а-яё]*','шлюх[а-яё]*','пид[а-яё]*','манда[а-яё]*',
 'идиот[а-яё]*','дебил[а-яё]*','кретин[а-яё]*','тупиц[а-яё]*','туп(ой|ая|ое|ые|ого|ому|ым|ых)','дурак[а-яё]*','глуп[а-яё]*','бездар[а-яё]*','урод[а-яё]*','мраз[а-яё]*','ничтож[а-яё]*','чмо[а-яё]*','лох[а-яё]*','сволоч[а-яё]*','ублюд[а-яё]*','коз[её]л[а-яё]*','твар[а-яё]*','долбо[её]б[а-яё]*','долба[её]б[а-яё]*',
 'fuck[[:alnum:]_]*','shit[[:alnum:]_]*','bitch[[:alnum:]_]*','asshole[[:alnum:]_]*','motherfucker[[:alnum:]_]*','dick[[:alnum:]_]*','cunt[[:alnum:]_]*','bastard[[:alnum:]_]*','bullshit[[:alnum:]_]*'
 ];
 field_name text; field_value text; w text; i integer; censored boolean := false;
begin
 if tg_op='INSERT' then new.status:='pending'; new.moderator_note:=''; end if;
 foreach field_name in array array['full_name','pen_name','about','experience','sample_text','sample_links','contacts'] loop
   field_value := case field_name when 'full_name' then new.full_name when 'pen_name' then new.pen_name when 'about' then new.about when 'experience' then new.experience when 'sample_text' then new.sample_text when 'sample_links' then new.sample_links else new.contacts end;
   if field_value is null then continue; end if;
   foreach w in array bad loop
     if field_value ~* ('(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)') then
       field_value := regexp_replace(field_value,'(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)','\1****\3','gi');
       censored := true;
     end if;
   end loop;
   case field_name
     when 'full_name' then new.full_name:=field_value;
     when 'pen_name' then new.pen_name:=field_value;
     when 'about' then new.about:=field_value;
     when 'experience' then new.experience:=field_value;
     when 'sample_text' then new.sample_text:=field_value;
     when 'sample_links' then new.sample_links:=field_value;
     when 'contacts' then new.contacts:=field_value;
   end case;
 end loop;
 if new.genres is not null then
   for i in 1..coalesce(array_length(new.genres,1),0) loop
     field_value:=new.genres[i];
     foreach w in array bad loop
       if field_value ~* ('(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)') then
         field_value:=regexp_replace(field_value,'(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)','\1****\3','gi'); censored:=true;
       end if;
     end loop;
     new.genres[i]:=field_value;
   end loop;
 end if;
 new.moderation_status := case when censored then 'censored' else 'clean' end;
 new.updated_at := now();
 return new;
end $$;
revoke all on function public.moderate_author_application() from public,anon,authenticated;
drop trigger if exists moderate_author_application on public.author_applications;
create trigger moderate_author_application before insert or update on public.author_applications for each row execute function public.moderate_author_application();

-- Extend existing reader-review moderation to mask common insults as well as profanity.
create or replace function public.moderate_book_review()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare
 meta jsonb; nm text;
 bad text[] := array[
 'хуй[а-яё]*','ху[яеиюй][а-яё]*','пизд[а-яё]*','ёб[а-яё]*','еб[а-яё]*',
 'заеб[а-яё]*','наеб[а-яё]*','выеб[а-яё]*','въеб[а-яё]*','уеб[а-яё]*','отъеб[а-яё]*','отеб[а-яё]*','проеб[а-яё]*','разъеб[а-яё]*','доеб[а-яё]*',
 'бля[а-яё]*','бляд[а-яё]*','муд[а-яё]*','гандон[а-яё]*','залуп[а-яё]*','сук[аи][а-яё]*','нах[уи][йяею][а-яё]*','пох[уи][йяею][а-яё]*',
 'дерьм[а-яё]*','говн[а-яё]*','сран[а-яё]*','жоп[а-яё]*','шлюх[а-яё]*','пид[а-яё]*','педик[а-яё]*','манда[а-яё]*',
 'идиот[а-яё]*','дебил[а-яё]*','кретин[а-яё]*','тупиц[а-яё]*','туп(ой|ая|ое|ые|ого|ому|ым|ых)','дурак[а-яё]*','глуп[а-яё]*','бездар[а-яё]*','урод[а-яё]*','мраз[а-яё]*','ничтож[а-яё]*','чмо[а-яё]*','лох[а-яё]*','сволоч[а-яё]*','ублюд[а-яё]*','коз[её]л[а-яё]*','твар[а-яё]*','долбо[её]б[а-яё]*','долба[её]б[а-яё]*',
 'fuck[[:alnum:]_]*','shit[[:alnum:]_]*','bitch[[:alnum:]_]*','asshole[[:alnum:]_]*','motherfucker[[:alnum:]_]*','dick[[:alnum:]_]*','cunt[[:alnum:]_]*','bastard[[:alnum:]_]*','bullshit[[:alnum:]_]*'
 ];
 w text;
begin
 if new.user_id is not null then
   select raw_user_meta_data into meta from auth.users where id=new.user_id;
   nm:=coalesce(nullif(btrim(meta->>'display_name'),''),nullif(btrim(meta->>'full_name'),''),nullif(btrim(meta->>'name'),''));
   if nm is null then select split_part(email,'@',1) into nm from auth.users where id=new.user_id; end if;
   new.author_name:=left(coalesce(nullif(nm,''),'Читатель'),60); new.bot_profile_id:=null; new.is_automated:=false;
 else
   select display_name into new.author_name from public.book_bot_profiles where id=new.bot_profile_id and is_active;
   if new.author_name is null then raise exception 'Неизвестный автоучастник'; end if;
   new.is_automated:=true;
 end if;
 if new.parent_id is not null and not exists(select 1 from public.book_reviews p where p.id=new.parent_id and p.book_id=new.book_id) then raise exception 'Ответ должен относиться к той же книге'; end if;
 foreach w in array bad loop
   if new.body ~* ('(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)') then
     new.body:=regexp_replace(new.body,'(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)','\1****\3','gi');
     new.moderation_status:='censored';
   end if;
 end loop;
 foreach w in array bad loop
   if new.author_name ~* ('(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)') then
     new.author_name:=regexp_replace(new.author_name,'(^|[^[:alnum:]_а-яё])('||w||')([^[:alnum:]_а-яё]|$)','\1****\3','gi'); new.moderation_status:='censored';
   end if;
 end loop;
 new.updated_at:=now(); return new;
end
$function$;
notify pgrst,'reload schema';

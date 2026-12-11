grant select on public.user_collaboration_roles to anon;
drop policy if exists "Public read approved collaboration badges" on public.user_collaboration_roles;
create policy "Public read approved collaboration badges" on public.user_collaboration_roles
for select to anon,authenticated using(
 role='moderator'
 or (role='author' and exists(
   select 1 from public.author_profiles p where p.owner_user_id=user_collaboration_roles.user_id and p.is_public=true
 ))
);
notify pgrst,'reload schema';
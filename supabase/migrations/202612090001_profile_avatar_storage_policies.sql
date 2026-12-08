-- Let each authenticated user manage only their own profile avatar files.
create policy "Users can upload their own profile avatars"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'gallery'
  and (storage.foldername(name))[1] = 'avatars'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy "Users can update their own profile avatars"
on storage.objects for update
to authenticated
using (
  bucket_id = 'gallery'
  and (storage.foldername(name))[1] = 'avatars'
  and (storage.foldername(name))[2] = (select auth.uid())::text
)
with check (
  bucket_id = 'gallery'
  and (storage.foldername(name))[1] = 'avatars'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy "Users can delete their own profile avatars"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'gallery'
  and (storage.foldername(name))[1] = 'avatars'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

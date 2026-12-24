-- Prevent hidden books and their files from being accessed by non-admin readers.
DROP POLICY IF EXISTS "Free or Pro subscribers read books" ON public.books;
CREATE POLICY "Free or Pro subscribers read books"
ON public.books FOR SELECT
TO anon, authenticated
USING (
  public.is_bookcheef_admin()
  OR (
    COALESCE(is_hidden, false) = false
    AND (is_free IS TRUE OR public.has_active_pro_subscription())
  )
);

DROP POLICY IF EXISTS "Book files readable by entitled readers" ON storage.objects;
CREATE POLICY "Book files readable by entitled readers"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'book-files'
  AND EXISTS (
    SELECT 1
    FROM public.books b
    WHERE b.id::text = (storage.foldername(objects.name))[1]
      AND (
        public.is_bookcheef_admin()
        OR (
          COALESCE(b.is_hidden, false) = false
          AND (b.is_free IS TRUE OR public.has_active_pro_subscription())
        )
      )
  )
);

DROP POLICY IF EXISTS "Users can read audio files for accessible books" ON storage.objects;
CREATE POLICY "Users can read audio files for accessible books"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'book-audio'
  AND EXISTS (
    SELECT 1
    FROM public.books b
    WHERE b.id::text = split_part(objects.name, '/', 2)
      AND (
        public.is_bookcheef_admin()
        OR (
          COALESCE(b.is_hidden, false) = false
          AND (b.is_free IS TRUE OR public.has_active_pro_subscription())
        )
      )
  )
);

-- The catalog view should obey the querying role's permissions and RLS.
ALTER VIEW public.book_catalog SET (security_invoker = true);
NOTIFY pgrst, 'reload schema';

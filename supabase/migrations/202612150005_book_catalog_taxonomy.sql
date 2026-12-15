create or replace view public.book_catalog as
select
  id,
  title,
  description,
  cover_url,
  author,
  age,
  genre,
  series,
  is_free,
  is_interactive,
  views,
  created_at,
  search_tags,
  category,
  subgenre,
  classification_tags,
  similar_book_ids,
  classification_summary
from public.books
where coalesce(is_hidden, false) = false;

notify pgrst,'reload schema';
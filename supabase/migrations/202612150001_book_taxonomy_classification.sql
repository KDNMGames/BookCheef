alter table public.books
  add column if not exists subgenre text not null default '',
  add column if not exists classification_tags text[] not null default '{}',
  add column if not exists classification_summary text not null default '',
  add column if not exists classification_reason text not null default '',
  add column if not exists classification_confidence numeric(4,3),
  add column if not exists similar_book_ids jsonb not null default '[]'::jsonb,
  add column if not exists classification_status text not null default 'pending',
  add column if not exists classification_version text not null default '',
  add column if not exists classification_updated_at timestamptz;

alter table public.user_book_submissions
  add column if not exists subgenre text not null default '',
  add column if not exists classification_tags text[] not null default '{}',
  add column if not exists classification_summary text not null default '',
  add column if not exists classification_reason text not null default '',
  add column if not exists classification_confidence numeric(4,3),
  add column if not exists similar_book_ids jsonb not null default '[]'::jsonb,
  add column if not exists classification_status text not null default 'pending',
  add column if not exists classification_version text not null default '',
  add column if not exists classification_updated_at timestamptz;

alter table public.books
  drop constraint if exists books_classification_status_check;
alter table public.books
  add constraint books_classification_status_check
  check (classification_status in ('pending','done','needs_text','failed'));

alter table public.user_book_submissions
  drop constraint if exists user_book_submissions_classification_status_check;
alter table public.user_book_submissions
  add constraint user_book_submissions_classification_status_check
  check (classification_status in ('pending','done','needs_text','failed'));

create index if not exists books_classification_status_idx
  on public.books (classification_status);
